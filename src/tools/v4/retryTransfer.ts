import { z } from 'zod';
import {
  TransferPostRetryBody,
  TransferPostRetryParams,
} from '../../client/generated/v4/transfers-retry.zod.js';
import { safeCreate } from './safeCreate.js';

export const RetryTransferSchema = {
  id: z.string().min(1).describe('ID of the transfer to retry or duplicate.'),
  action: TransferPostRetryBody.shape.action,
  reference: TransferPostRetryBody.shape.reference,
  meta: TransferPostRetryBody.shape.meta,
  callback_url: TransferPostRetryBody.shape.callback_url,
};

export type RetryTransferArgs = {
  id: string;
  action: 'retry' | 'duplicate';
  reference?: string;
  meta?: Record<string, string>;
  callback_url?: string;
};

export async function retryTransfer(args: RetryTransferArgs) {
  const strict = z.object(RetryTransferSchema).safeParse(args);
  if (!strict.success) {
    throw new Error(
      `Transfer retry failed tool schema validation: ${strict.error.message}`,
    );
  }

  const { id, ...bodyInput } = strict.data;
  const idParsed = TransferPostRetryParams.safeParse({ id });
  if (!idParsed.success) {
    throw new Error(
      `Transfer id failed generated schema validation: ${idParsed.error.message}`,
    );
  }

  const body = TransferPostRetryBody.safeParse(bodyInput);
  if (!body.success) {
    throw new Error(
      `Transfer retry body failed generated schema validation: ${body.error.message}`,
    );
  }

  // A retry or a duplicate is a new payout, so a timeout or a 5xx is "unknown", never "failed": a second call would
  // send it again under a new idempotency key. No lookup and no `reference` go to safeCreate, so it never sends twice
  // by itself, and the key is never the original transfer's (createTransfer uses the reference as its key).
  const { reference } = body.data as { reference?: string };
  return safeCreate({
    path: `/transfers/${encodeURIComponent(idParsed.data.id)}/retries`,
    body: body.data,
    label: 'retry transfer',
    lookupHint:
      `The payout may have been sent. Check get_transfer for ${idParsed.data.id}, and list_transfers for today` +
      `${reference ? ` for reference ${reference}` : ''}: a retry or duplicate can be a transfer of its own. ` +
      'Retry only once both show that nothing was sent.',
  });
}
