import { CachingStorage, MemoryStorage, PgStorage, TriviaStorage } from './storage';


const env = (name: string, defaultValue?: string): string => {

   const value = process.env[name];
   if (!value && typeof defaultValue === 'undefined') {
      throw new Error(`Missing required environment variable: ${name}`);
   }
   return value ?? defaultValue!;
}

// STORAGE=memory runs without a database, on made-up test data that is lost on restart (for
// staging). MEMORY_STORAGE_EMAILS adds comma-separated real addresses as users, for magic links.
const useMemoryStorage = env('STORAGE', 'postgres') === 'memory';

const pgOptions = useMemoryStorage ? undefined : {
   user: env('POSTGRES_USER'),
   host: env('POSTGRES_HOST'),
   database: env('POSTGRES_DATABASE'),
   password: env('POSTGRES_PASSWORD'),
   port: +env('POSTGRES_PORT', '5432')
};

function createStorage(): TriviaStorage {
   if (pgOptions) {
      return new PgStorage(pgOptions);
   }
   const emails = env('MEMORY_STORAGE_EMAILS', '').split(',').map(email => email.trim()).filter(Boolean);
   return new MemoryStorage(emails);
}

export const config = {
   production: true,
   pgOptions: pgOptions,
   baseUrl: env('BASE_URL'),
   // Origin of the frontend when it is served from a different host than this API, e.g.
   // https://trivia.thatpagethere.com. Leave unset when frontend and API share one origin.
   frontendUrl: env('FRONTEND_URL', '').replace(/\/+$/, ''),
   storage: new CachingStorage(createStorage()),
   port: +env('PORT', '3333'),
   mailgun: {
      apiKey: env('MAILGUN_APIKEY'),
      domain: env('MAILGUN_DOMAIN')
   },
   mailFrom: 'Trivia Bot <triviabot@thatpagethere.com>',
   SLACK_OATH_SECRET: env('SLACK_OATH_SECRET'),
   // Incoming webhook for posting results to Slack. Unset (e.g. on staging) logs them instead.
   SLACKHOOK_URL: env('SLACKHOOK_URL', ''),
   JWT_SECRET: env('JWT_SECRET')
};
