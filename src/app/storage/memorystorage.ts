import * as gravatar from 'gravatar';
import { daysAgo, getDayNumber, GuessWire, QuestionWire, range, userFull } from '@scottglz/trivia2025-shared';
import { TriviaStorage } from './triviastorage';

interface StoredUser {
   userid: number;
   username: string;
   email: string;
   startday: string;
   startstop: string[];
}

interface StoredQuestion {
   day: string;
   q: string;
   a: string | null;
}

interface StoredComment {
   logid: number;
   logtime: Date;
   day: string;
   userid: number;
   comment: string;
}

/**
 * Keeps everything in memory, starting from a small set of made-up test data. For staging and
 * local testing without a database: all changes are lost when the server restarts.
 */
export default class MemoryStorage implements TriviaStorage {
   private users: StoredUser[] = [];
   private questions = new Map<string, StoredQuestion>();
   private guesses: GuessWire[] = [];
   private comments: StoredComment[] = [];
   private nextUserId = 1;
   private nextGuessId = 1;
   private nextLogId = 1;

   /**
    * @param extraUserEmails real addresses to add as test users, so magic-link sign-in can be tested
    */
   constructor(extraUserEmails: string[] = []) {
      this.seed(extraUserEmails);
      console.log(`Using in-memory test storage with ${this.users.length} users and ${this.questions.size} questions`);
   }

   async getUsers(): Promise<userFull[]> {
      return this.users.map(user => ({
         userid: user.userid,
         username: user.username,
         startday: user.startday,
         email: user.email,
         activeRanges: toActiveRanges(user.startstop),
         avatarUrl: gravatar.url(user.email, { protocol: 'https', default: 'robohash' })
      }));
   }

   async createUser(name: string, email: string, startday: string): Promise<userFull> {
      const user: StoredUser = { userid: this.nextUserId++, username: name, email, startday, startstop: [startday] };
      this.users.push(user);
      return (await this.getUsers()).find(u => u.userid === user.userid)!;
   }

   async startStopUser(userid: number, day: string) {
      const user = this.requireUser(userid);
      if (user.startstop.includes(day)) {
         throw new Error(`User ${userid} already has a start/stop on ${day}`);
      }
      user.startstop.push(day);
   }

   async getFullQuestions(earliestDay: string, latestDay: string): Promise<QuestionWire[]> {
      return [...this.questions.values()]
         .filter(question => question.day >= earliestDay && question.day <= latestDay)
         .sort((a, b) => b.day.localeCompare(a.day))
         .map(question => ({
            day: question.day,
            id: question.day,
            q: question.q,
            a: question.a,
            guesses: this.guesses.filter(guess => guess.day === question.day).map(guess => ({ ...guess }))
         }));
   }

   async upsertQuestions(questions: { day: string; q: string }[]) {
      for (const question of questions) {
         this.questions.set(question.day, { day: question.day, q: question.q, a: null });
      }
   }

   async insertGuess(day: string, userid: number, guess: string) {
      this.requireQuestion(day);
      this.requireUser(userid);
      if (this.guesses.some(g => g.day === day && g.userid === userid)) {
         throw new Error(`User ${userid} already guessed on ${day}`);
      }
      this.guesses.push({ guessid: this.nextGuessId++, day, userid, guess, correct: null });
   }

   async insertAnswerAndGrades(day: string, answer: string, grades: { correct: boolean; userid: number }[]) {
      await this.updateAnswer(day, answer);
      for (const grade of grades) {
         await this.updateGrade(day, grade.userid, grade.correct);
      }
   }

   async updateAnswer(day: string, answer: string) {
      const question = this.questions.get(day);
      if (question) {
         question.a = answer;
      }
   }

   async updateGrade(day: string, userid: number, correct: boolean) {
      for (const guess of this.guesses) {
         if (guess.day === day && guess.userid === userid) {
            guess.correct = correct;
         }
      }
   }

   async getComments(day: string) {
      return this.comments.filter(comment => comment.day === day).map(comment => ({ ...comment }));
   }

   async insertComment(day: string, userid: number, comment: string) {
      this.requireQuestion(day);
      this.comments.push({ logid: this.nextLogId++, logtime: new Date(), day, userid, comment });
   }

   private requireUser(userid: number) {
      const user = this.users.find(u => u.userid === userid);
      if (!user) {
         throw new Error(`No user ${userid}`);
      }
      return user;
   }

   private requireQuestion(day: string) {
      const question = this.questions.get(day);
      if (!question) {
         throw new Error(`No question for ${day}`);
      }
      return question;
   }

   private seed(extraUserEmails: string[]) {
      const userNames = ['Ada L', 'Grace H', 'Alan T', 'Edsger D'];
      for (const name of userNames) {
         const email = name.toLowerCase().replace(/\W+/g, '.') + '@example.com';
         this.users.push({ userid: this.nextUserId++, username: name, email, startday: '2018-01-01', startstop: ['2018-01-01'] });
      }
      extraUserEmails.forEach((email, i) => {
         this.users.push({ userid: this.nextUserId++, username: `Tester ${i + 1}`, email, startday: '2018-01-01', startstop: ['2018-01-01'] });
      });

      const bank: [string, string][] = [
         ['What\'s the third letter of the Greek alphabet, after alpha and beta?', 'Gamma'],
         ['What raft, launched in 1947, was named for a name of the Incan creator god Viracocha?', 'Kon-Tiki'],
         ['What is the world\'s largest family-owned liquor company, headquartered in Bermuda since leaving Cuba?', 'Bacardi'],
         ['What semi-synthetic fiber was originally called "artificial silk" when first made from wood pulp?', 'Rayon'],
         ['Plato\'s "Ring of Gyges" and the Cap of Hades both granted what power?', 'Invisibility'],
         ['What is the only planet in our solar system that rotates on its side?', 'Uranus'],
         ['Which element has the chemical symbol "W"?', 'Tungsten'],
         ['What is the longest river in South America?', 'Amazon'],
         ['Which composer wrote "The Four Seasons"?', 'Vivaldi'],
         ['What is the smallest prime number?', '2'],
         ['In which city is the Alhambra palace?', 'Granada'],
         ['What gas makes up most of Earth\'s atmosphere?', 'Nitrogen'],
         ['Who painted "The Persistence of Memory"?', 'Dali'],
         ['What is the hardest natural substance?', 'Diamond']
      ];
      const wrongGuesses = ['No idea', 'Pass', 'Something with an X?', 'Blue'];

      // Question n days ago for each entry: past days are answered and graded, the last two are
      // still open, and tomorrow's exists but isn't shown yet.
      const days = bank.length;
      bank.forEach(([q, a], i) => {
         const n = days - 2 - i;
         const day = daysAgo(n);
         this.questions.set(day, { day, q, a: null });
         this.users.forEach((user, u) => {
            // Real test accounts guess on every graded day, so they can see the answers, and leave
            // yesterday and today open to guess.
            const isTester = u >= userNames.length;
            const skip = n < 0 || (isTester ? n <= 1 : (i + u) % 5 === 4 || (n <= 1 && u === 0));
            if (skip) {
               return;
            }
            const right = (i * 7 + u * 3) % 4 !== 0;
            this.guesses.push({
               guessid: this.nextGuessId++,
               day,
               userid: user.userid,
               guess: right ? a : wrongGuesses[(i + u) % wrongGuesses.length],
               correct: null
            });
         });
         if (n >= 2) {
            const question = this.questions.get(day)!;
            question.a = a;
            for (const guess of this.guesses.filter(g => g.day === day)) {
               guess.correct = guess.guess === a;
            }
         }
      });
   }
}

function toActiveRanges(startstop: string[]): range[] {
   const nums = [...startstop].sort().map(getDayNumber);
   if (nums.length % 2) {
      nums.push(1e20);
   }
   const ranges: range[] = [];
   for (let i = 0; i < nums.length - 1; i += 2) {
      ranges.push([nums[i], nums[i + 1]]);
   }
   return ranges;
}
