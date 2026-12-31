/**
 * The only place that talks to Claude.
 *
 * ask() returns an answer that matches the zod schema, or throws. Every call is
 * written to ai_logs, including failed ones. Without a client it uses the
 * caller's own rule-based sample answer, and says so in `source`.
 */
const Anthropic = require('@anthropic-ai/sdk');
const { betaZodOutputFormat } = require('@anthropic-ai/sdk/helpers/beta/zod');

const { AppError, UnusableAnswerError } = require('../lib/errors');
const logger = require('./logger');

const DEFAULT_MODEL = 'claude-opus-5-6';
const MAX_TOKENS = 16000;

const STOP_REASONS = {
  refusal: 'the model declined the request',
  max_tokens: 'the answer was cut off',
  schema_enforcement_failed: 'the answer did not match the expected shape',
};

/** Turn an SDK error into something we can show. Most specific first. */
function toAppError(error) {
  if (error instanceof AppError) return error;
  if (error instanceof Anthropic.AuthenticationError) return new AppError(503, 'The Claude API key was not accepted.');
  if (error instanceof Anthropic.RateLimitError) return new AppError(503, 'Claude is busy. Try again in a minute.');
  if (error instanceof Anthropic.APIConnectionError) return new AppError(503, 'Could not reach Claude. Try again.');
  if (error instanceof Anthropic.APIError) return new AppError(502, 'Claude returned an error. Try again.');
  return new UnusableAnswerError('it could not be read');
}

async function askClaude(client, model, { schema, system, user }) {
  const response = await client.beta.messages.parse({
    model,
    max_tokens: MAX_TOKENS,
    // Opus 5.6 always thinks; effort is how depth is set.
    output_config: { effort: 'medium', format: betaZodOutputFormat(schema) },
    // If a safety check declines the request, the API retries on another model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    messages: [{ role: 'user', content: user }],
  });
  return response;
}

function createAI({ client = null, model = DEFAULT_MODEL } = {}) {
  async function ask({ module, schema, system, user, db, sample, logMeta = {} }) {
    const started = Date.now();
    const log = {
      module,
      prompt: `SYSTEM:\n${system}\n\nUSER:\n${user}`,
      response: '',
      model: client ? model : 'sample-rules',
      success: false,
      ...logMeta,
    };

    try {
      let answer;
      if (client) {
        const response = await askClaude(client, model, { schema, system, user });
        log.model = response.model;
        log.promptTokens = response.usage?.input_tokens ?? null;
        log.outputTokens = response.usage?.output_tokens ?? null;
        log.response = response.content.filter((block) => block.type === 'text').map((block) => block.text).join('');
        if (response.stop_reason !== 'end_turn') {
          throw new UnusableAnswerError(STOP_REASONS[response.stop_reason] ?? 'it did not finish');
        }
        answer = response.parsed_output;
        if (!answer) throw new UnusableAnswerError('it was empty');
      } else {
        answer = schema.parse(sample());
        log.response = JSON.stringify(answer);
      }
      log.success = true;
      log.parsedOutput = answer;
      return { answer, source: client ? 'claude' : 'sample' };
    } catch (error) {
      log.errorMessage = error.message;
      logger.error('AI call failed', { module, error: error.message });
      throw toAppError(error);
    } finally {
      log.latencyMs = Date.now() - started;
      try {
        await db.aiLog.create({ data: log });
      } catch (error) {
        logger.warn('Could not write the AI log', { error: error.message });
      }
    }
  }

  return { ask, live: Boolean(client) };
}

module.exports = { createAI, DEFAULT_MODEL };
