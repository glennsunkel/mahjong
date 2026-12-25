import { defineBackend } from '@aws-amplify/backend';
import { Stack } from 'aws-cdk-lib';
import { auth } from './auth/resource';
import { data } from './data/resource';

const backend = defineBackend({ auth, data });

/**
 * Sign-in codes are sent through Amazon SES. By default Cognito looks for an SES identity that is the
 * full sender address. Here the verified identity is the whole domain, so Cognito is pointed at the
 * domain of MAHJONG_FROM_EMAIL. Set MAHJONG_SES_IDENTITY to use another verified identity
 * (for example a single verified address).
 */
const fromEmail = process.env.MAHJONG_FROM_EMAIL ?? '';
const identity = process.env.MAHJONG_SES_IDENTITY ?? fromEmail.split('@')[1];
const { cfnUserPool } = backend.auth.resources.cfnResources;
const stack = Stack.of(cfnUserPool);
cfnUserPool.addPropertyOverride('EmailConfiguration.SourceArn', `arn:${stack.partition}:ses:${stack.region}:${stack.account}:identity/${identity}`);
