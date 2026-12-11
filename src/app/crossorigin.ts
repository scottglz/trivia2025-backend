import { NextFunction, Request, Response } from 'express';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originOf(name: string, url: string) {
   if (!url) {
      return '';
   }
   try {
      return new URL(url).origin;
   }
   catch {
      console.error(`${name} is not a full URL (expected e.g. https://example.com): "${url}"`);
      return '';
   }
}

/**
 * Lets the frontend, served from its own origin, call this API with the login cookie, and
 * refuses state-changing requests sent from any other browser origin.
 *
 * Only the one configured frontend origin is ever allowed. Requests without an Origin header
 * (server-to-server calls such as Slack's slash command or the mail webhook) are not affected.
 * With no frontend URL configured (frontend and API on one origin) this does nothing.
 */
export function crossOrigin(frontendUrl: string, baseUrl: string) {
   const frontendOrigin = originOf('FRONTEND_URL', frontendUrl);
   const allowedOrigins = new Set([frontendOrigin, originOf('BASE_URL', baseUrl)].filter(Boolean));
   console.log(frontendOrigin
      ? `Cross-origin requests allowed from ${frontendOrigin}`
      : 'FRONTEND_URL not set: same-origin mode');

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
