/** Provider-independent boundary. No online payment adapter is enabled. */
export interface PaymentProvider {
    createPayment(input: {
        bookingId: string;
        amountMinor: bigint;
        currency: string;
        idempotencyKey: string;
    }): Promise<{
        providerReference: string;
        redirectUrl?: string;
    }>;
    verifyWebhook(body: string, signature: string): Promise<{
        providerReference: string;
        status: 'paid' | 'failed';
        amountMinor: bigint;
        currency: string;
    }>;
}
export function onlinePayments(): PaymentProvider { throw new Error('Online payments are disabled until an approved provider and verified credentials are configured.'); }
