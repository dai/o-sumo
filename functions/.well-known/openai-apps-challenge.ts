/**
 * Cloudflare Pages Function that serves `/.well-known/openai-apps-challenge`.
 *
 * The ChatGPT app directory asks the operator to prove control of the domain by
 * publishing a challenge token at this path. The token is issued per submission
 * draft in the OpenAI portal, so it lives in the `OPENAI_APPS_CHALLENGE` Pages
 * secret and never in the repository.
 *
 * Behavior:
 *   - GET / HEAD with the secret configured: 200, `text/plain`, body is the
 *     token verbatim (no added newline, no JSON wrapper).
 *   - GET / HEAD without the secret: 404, so an unconfigured deployment cannot
 *     be mistaken for a verified domain.
 *   - Any other method: 405.
 *
 * Set the secret after the portal issues the token, then redeploy:
 *   `wrangler pages secret put OPENAI_APPS_CHALLENGE --project-name o-sumo`
 * Store the token without surrounding whitespace; the body is returned as-is.
 */

export interface OpenAiAppsChallengeEnv {
  OPENAI_APPS_CHALLENGE?: string;
}

const TEXT_PLAIN = 'text/plain; charset=utf-8';

function notConfigured(): Response {
  return new Response('Not Found', {
    status: 404,
    headers: {
      'Content-Type': TEXT_PLAIN,
      'Cache-Control': 'no-store',
    },
  });
}

export const onRequestGet: PagesFunction<OpenAiAppsChallengeEnv> = async ({ env }) => {
  const token = env?.OPENAI_APPS_CHALLENGE;
  if (typeof token !== 'string' || token.trim() === '') {
    return notConfigured();
  }
  return new Response(token, {
    status: 200,
    headers: {
      'Content-Type': TEXT_PLAIN,
      'Cache-Control': 'no-store',
    },
  });
};

/**
 * Catch-all handler. Pages prefers the method-specific export, so this only
 * runs for methods without their own export (HEAD, POST, PUT, ...).
 */
export const onRequest: PagesFunction<OpenAiAppsChallengeEnv> = async (context) => {
  const method = context.request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD') {
    return onRequestGet(context);
  }
  return new Response(null, {
    status: 405,
    headers: {
      Allow: 'GET, HEAD',
      'Cache-Control': 'no-store',
    },
  });
};
