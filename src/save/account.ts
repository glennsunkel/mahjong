/**
 * Player accounts: sign in with an email address and a one-time code.
 *
 * The real service is AWS Amplify (Cognito for accounts, a small data table for saved items).
 * Its settings are in amplify_outputs.json, which exists only after the backend has been deployed.
 * Without that file, the local development server offers test accounts that live on the device,
 * so the screens can be tried. The built site offers no sign-in at all in that case.
 */
import type { CloudBackend, CloudDoc, KeyValue } from './store';

export interface AccountUser {
  id: string;
  email: string;
}

export interface Account {
  /** cloud: the real service. test: accounts kept on this device. none: sign-in is not set up. */
  readonly kind: 'cloud' | 'test' | 'none';
  /** Sends a one-time code to the address. A new address gets a new account. */
  requestCode(email: string): Promise<void>;
  /** Finishes signing in. Throws an Error whose message can be shown to the player. */
  confirmCode(code: string): Promise<AccountUser>;
  signOut(): Promise<void>;
  /** False when the service no longer accepts this device's sign-in. True when it does, or when that cannot be checked now. */
  stillSignedIn(): Promise<boolean>;
  cloud(user: AccountUser): CloudBackend;
}

const REMEMBER = 'mahjong3.account';
const outputs = Object.values(import.meta.glob('../../amplify_outputs.json', { eager: true, import: 'default' }))[0] as Record<string, unknown> | undefined;

/** The player who signed in on this device last time, without asking the network. */
export function rememberedUser(storage: KeyValue): AccountUser | null {
  try {
    const u = JSON.parse(storage.getItem(REMEMBER) ?? 'null') as AccountUser | null;
    return u && typeof u.id === 'string' && typeof u.email === 'string' ? u : null;
  } catch {
    return null;
  }
}

function remember(storage: KeyValue, user: AccountUser | null): void {
  try {
    if (user) storage.setItem(REMEMBER, JSON.stringify(user));
    else storage.removeItem(REMEMBER);
  } catch {
    // The player is asked to sign in again next time.
  }
}

const errorName = (err: unknown): string => (err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '');

/** Turns a service error into a sentence for the player. */
function friendly(err: unknown): Error {
  switch (errorName(err)) {
    case 'CodeMismatchException':
    case 'NotAuthorizedException':
      return new Error('That code is not right. Check the newest email and try again.');
    case 'ExpiredCodeException':
      return new Error('That code is too old. Ask for a new code.');
    case 'LimitExceededException':
    case 'TooManyRequestsException':
    case 'TooManyFailedAttemptsException':
      return new Error('Too many tries. Wait a few minutes, then try again.');
    case 'InvalidParameterException':
    case 'InvalidEmailRoleAccessPolicyException':
      return new Error('That email address was not accepted. Check it and try again.');
    case 'NetworkError':
      return new Error('No connection. Check the internet and try again.');
    default:
      return new Error('Signing in did not work. Check the internet connection and try again.');
  }
}

// ------------------------------------------------------------------ the real service

function amplifyAccount(storage: KeyValue, config: Record<string, unknown>): Account {
  let configured: Promise<typeof import('aws-amplify/auth')> | null = null;
  // Loaded only when an account is used, so players without one do not download it.
  const auth = () =>
    (configured ??= (async () => {
      const [{ Amplify }, mod] = await Promise.all([import('aws-amplify'), import('aws-amplify/auth')]);
      Amplify.configure(config);
      return mod;
    })());

  let email = '';
  let step: 'sign-up' | 'sign-in' | null = null;

  /** Starts a sign-in for an address that already has an account. Returns true when signed in without a code. */
  async function startSignIn(): Promise<boolean> {
    const a = await auth();
    let { nextStep } = await a.signIn({ username: email, options: { authFlowType: 'USER_AUTH', preferredChallenge: 'EMAIL_OTP' } });
    if (nextStep.signInStep === 'CONTINUE_SIGN_IN_WITH_FIRST_FACTOR_SELECTION') ({ nextStep } = await a.confirmSignIn({ challengeResponse: 'EMAIL_OTP' }));
    switch (nextStep.signInStep) {
      case 'DONE':
        return true;
      case 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE':
        step = 'sign-in';
        return false;
      case 'CONFIRM_SIGN_UP':
        // The account was started earlier but its address was never confirmed.
        await a.resendSignUpCode({ username: email });
        step = 'sign-up';
        return false;
      default:
        throw new Error('This account cannot sign in with an email code.');
    }
  }

  async function finish(): Promise<AccountUser> {
    const a = await auth();
    const current = await a.getCurrentUser();
    const user = { id: current.userId, email };
    remember(storage, user);
    step = null;
    return user;
  }

  return {
    kind: 'cloud',
    async requestCode(address) {
      email = address.trim().toLowerCase();
      step = null;
      try {
        const a = await auth();
        // A sign-in left over on this device would block a new one.
        await a.signOut().catch(() => {});
        try {
          await a.signUp({ username: email, options: { userAttributes: { email }, autoSignIn: { authFlowType: 'USER_AUTH' } } });
          step = 'sign-up';
        } catch (err) {
          // The service always says when an address has an account already. Then it is a sign-in.
          if (errorName(err) !== 'UsernameExistsException') throw err;
          await startSignIn();
        }
      } catch (err) {
        throw err instanceof Error && errorName(err) === 'Error' ? err : friendly(err);
      }
    },
    async confirmCode(code) {
      if (!step) throw new Error('Ask for a code first.');
      try {
        const a = await auth();
        if (step === 'sign-up') {
          const { nextStep } = await a.confirmSignUp({ username: email, confirmationCode: code });
          if (nextStep.signUpStep === 'COMPLETE_AUTO_SIGN_IN') {
            const done = await a.autoSignIn();
            if (done.nextStep.signInStep === 'DONE') return await finish();
          }
          // The address is confirmed, but the service wants a sign-in of its own.
          if (await startSignIn()) return await finish();
          throw Object.assign(new Error('Your email address is confirmed. We sent one more code to finish signing in. Enter that code.'), { name: 'Error' });
        }
        const { nextStep } = await a.confirmSignIn({ challengeResponse: code });
        if (nextStep.signInStep !== 'DONE') throw new Error('That code is not right. Check the newest email and try again.');
        return await finish();
      } catch (err) {
        throw err instanceof Error && errorName(err) === 'Error' ? err : friendly(err);
      }
    },
    async signOut() {
      remember(storage, null);
      try {
        await (await auth()).signOut();
      } catch {
        // Without a connection the device still forgets the player.
      }
    },
    async stillSignedIn() {
      try {
        const session = await (await auth()).fetchAuthSession();
        return session.tokens !== undefined;
      } catch (err) {
        // Only a clear refusal counts. A missing connection does not sign the player out.
        return !['NotAuthorizedException', 'UserNotFoundException', 'UserUnAuthenticatedException'].includes(errorName(err));
      }
    },
    cloud(user) {
      const client = (async () => {
        await auth();
        return (await import('aws-amplify/api')).generateClient();
      })();
      const run = async (query: string, variables: Record<string, unknown>): Promise<Record<string, unknown>> => {
        const result = (await (await client).graphql({ query, variables, authMode: 'userPool' })) as { data?: Record<string, unknown>; errors?: unknown[] };
        if (result.errors?.length) throw new Error('The save service refused the request.');
        return result.data ?? {};
      };
      const known = new Set<string>();
      const idOf = (key: string) => `${user.id}.${key}`;
      return {
        async load() {
          const docs: CloudDoc[] = [];
          let nextToken: string | null = null;
          do {
            const data = await run(`query List($nextToken: String) { listSaveDocs(limit: 200, nextToken: $nextToken) { items { id key value savedAt } nextToken } }`, { nextToken });
            const page = data.listSaveDocs as { items: { id: string; key: string; value: string; savedAt: number }[]; nextToken: string | null };
            for (const item of page.items) {
              if (item.id === idOf(item.key)) known.add(item.key);
              try {
                docs.push({ key: item.key, value: JSON.parse(item.value), updatedAt: item.savedAt });
              } catch {
                // A record that cannot be read is skipped. The device's own copy is kept.
              }
            }
            nextToken = page.nextToken;
          } while (nextToken);
          return docs;
        },
        async save(doc) {
          const input = { id: idOf(doc.key), key: doc.key, value: JSON.stringify(doc.value ?? null), savedAt: doc.updatedAt };
          const update = () => run(`mutation Update($input: UpdateSaveDocInput!) { updateSaveDoc(input: $input) { id } }`, { input });
          if (known.has(doc.key)) {
            await update();
            return;
          }
          try {
            await run(`mutation Create($input: CreateSaveDocInput!) { createSaveDoc(input: $input) { id } }`, { input });
          } catch {
            // Another device made the record first.
            await update();
          }
          known.add(doc.key);
        },
      };
    },
  };
}

// ------------------------------------------------------------------ test accounts on the local development server

function testAccount(storage: KeyValue): Account {
  let email = '';
  return {
    kind: 'test',
    async requestCode(address) {
      email = address.trim().toLowerCase();
    },
    async confirmCode(code) {
      if (!email) throw new Error('Ask for a code first.');
      if (!/^\d{6}$/.test(code)) throw new Error('That code is not right. In test mode any six digits work.');
      const user = { id: `test-${email.replace(/[^a-z0-9]+/g, '-')}`, email };
      remember(storage, user);
      return user;
    },
    async signOut() {
      remember(storage, null);
    },
    async stillSignedIn() {
      return true;
    },
    cloud(user) {
      const key = `mahjong3.testcloud.${user.id}`;
      const all = (): Record<string, CloudDoc> => {
        try {
          return JSON.parse(storage.getItem(key) ?? '{}') as Record<string, CloudDoc>;
        } catch {
          return {};
        }
      };
      return {
        async load() {
          return Object.values(all());
        },
        async save(doc) {
          storage.setItem(key, JSON.stringify({ ...all(), [doc.key]: doc }));
        },
      };
    },
  };
}

const noAccount: Account = {
  kind: 'none',
  async requestCode() {
    throw new Error('Sign-in is not set up on this site yet.');
  },
  async confirmCode() {
    throw new Error('Sign-in is not set up on this site yet.');
  },
  async signOut() {},
  async stillSignedIn() {
    return true;
  },
  cloud() {
    return { load: async () => [], save: async () => {} };
  },
};

export function createAccount(storage: KeyValue): Account {
  if (outputs) return amplifyAccount(storage, outputs);
  return import.meta.env.DEV ? testAccount(storage) : noAccount;
}
