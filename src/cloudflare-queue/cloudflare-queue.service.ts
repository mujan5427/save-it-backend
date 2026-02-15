import { Injectable } from '@nestjs/common';

@Injectable()
export class CloudflareQueueService {
  async sendBookmarkMessage(payload: {
    bookmarkId: string;
    url: string;
  }): Promise<void> {
    const accountId = process.env.CF_ACCOUNT_ID;
    const queueId = process.env.CF_QUEUE_ID;
    const token = process.env.CF_QUEUES_API_TOKEN;

    if (!accountId || !queueId || !token) {
      return;
    }

    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/queues/${queueId}/messages`;
    console.log(`[Log] Cloudflare Queue URL: ${url}`);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ body: payload }),
      });

      if (res.ok) {
        const text = await res.text();
        console.log(
          '[Queue] send success',
          JSON.stringify(payload),
          res.status,
          text.slice(0, 500),
        );
      } else {
        const text = await res.text();
        console.error(
          '[Queue] send failed',
          res.status,
          res.statusText,
          text.slice(0, 500),
        );
      }
    } catch (err) {
      console.error('[Queue] send failed', err);
    }
  }
}
