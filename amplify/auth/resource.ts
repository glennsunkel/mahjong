import { defineAuth } from '@aws-amplify/backend';

/**
 * Player accounts. A player signs in with their email address and a one-time code sent by email.
 *
 * Cognito sends one-time sign-in codes only through Amazon SES, not through its built-in sender.
 * MAHJONG_FROM_EMAIL must be an address (or an address on a domain) that is verified in Amazon SES
 * in the same region. Set it in the shell for a sandbox, and as an environment variable of the
 * Amplify app for deployed branches.
 */
const fromEmail = process.env.MAHJONG_FROM_EMAIL;
if (!fromEmail) throw new Error('Set MAHJONG_FROM_EMAIL to an address verified in Amazon SES. Sign-in codes are sent from it.');

export const auth = defineAuth({
  loginWith: {
    email: {
      otpLogin: true,
      verificationEmailStyle: 'CODE',
      verificationEmailSubject: 'Your Mahjong sign-in code',
      verificationEmailBody: (createCode: () => string) => `Your Mahjong code is ${createCode()}`,
    },
  },
  senders: {
    email: {
      fromEmail,
      fromName: 'Mahjong',
    },
  },
});
