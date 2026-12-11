import { NextFunction, Request, Response } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Lets the frontend, served from its own origin, call this API with the login cookie, and
 * refuses state-changing requests sent from any other browser origin.
 *
 * Only the one configured frontend origin is ever allowed. Requests without an Origin header
 * (server-to-server calls such as Slack's slash command or the mail webhook) are not affected.
 * With no frontend URL configured (frontend and API on one origin) this does nothing.
 */
export function crossOrigin(frontendUrl: string, baseUrl: string) {
   const allowedOrigins = new Set<string>();
   for (const url of [frontendUrl, baseUrl]) {
      if (url) {
         allowedOrigins.add(new URL(url).origin);
      }
   }
   const frontendOrigin = frontendUrl ? new URL(frontendUrl).origin : '';

   return function (req: Request, res: Response, next: NextFunction) {
      const origin = req.headers.origin;

      if (frontendOrigin && origin === frontendOrigin) {
         res.setHeader('Access-Control-Allow-Origin', frontendOrigin);
         res.setHeader('Access-Control-Allow-Credentials', 'true');
         res.append('Vary', 'Origin');
         if (req.method === 'OPTIONS') {
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.setHeader('Access-Control-Max-Age', '600');
            res.sendStatus(204);
            return;
         }
      }

      if (frontendOrigin && origin && !SAFE_METHODS.has(req.method) && !allowedOrigins.has(origin)) {
         res.status(403).send({ status: 403, message: 'Origin not allowed' });
         return;
      }

      next();
   };
}
