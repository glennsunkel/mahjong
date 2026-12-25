import { a, defineData, type ClientSchema } from '@aws-amplify/backend';

/**
 * Saved progress. One record for each saved item of each player: settings, solitaire progress,
 * a match in progress, and each career slot. A player can read and write only their own records.
 */
const schema = a.schema({
  SaveDoc: a
    .model({
      /** Which item this is, for example "settings" or "career.1". */
      key: a.string().required(),
      /** The item as JSON text. The text "null" means the item was removed. */
      value: a.string().required(),
      /** When the item was last changed on a device, in milliseconds. The newest copy wins. */
      savedAt: a.float().required(),
    })
    .authorization((allow) => [allow.owner()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: 'userPool' },
});
