import {exactMoney} from './money';
export type RouteStop = {
    requestId: string;
    kind: 'pickup' | 'dropoff';
    town: string;
    passengers: number;
    smallLuggage: number;
    largeLuggage: number;
    childSeats: number;
};
export function validateSegments(stops: RouteStop[], capacity: {
    passengers: number;
    smallLuggage: number;
    largeLuggage: number;
    childSeats: number;
}) {
    const aboard = new Set<string>(), picked = new Set<string>();
    const totals = { passengers: 0, smallLuggage: 0, largeLuggage: 0, childSeats: 0 };
    for (const stop of stops) {
        if (stop.kind === 'pickup') {
            if (picked.has(stop.requestId))
                throw new Error('Duplicate pickup');
            picked.add(stop.requestId);
            aboard.add(stop.requestId);
        }
        else {
            if (!aboard.delete(stop.requestId))
                throw new Error('Pickup must precede drop-off');
        }
        const sign = stop.kind === 'pickup' ? 1 : -1;
        for (const key of Object.keys(totals) as (keyof typeof totals)[]) {
            totals[key] += sign * stop[key];
            if (totals[key] > capacity[key])
                throw new Error(`${key} capacity exceeded`);
            if (totals[key] < 0)
                throw new Error('Invalid route load');
        }
    }
    if (aboard.size || Object.values(totals).some(Boolean))
        throw new Error('Missing drop-off');
    return true;
}
export function financialTotals(input: {
    prices: bigint[];
    payments: bigint[];
    refunds: bigint[];
    driverCost: bigint;
    otherCosts: bigint;
    payouts: bigint[];
}) {
    const sum = (v: bigint[]) => v.reduce((a, b) => a + b, 0n), expected = sum(input.prices), collected = sum(input.payments) - sum(input.refunds), paid = sum(input.payouts);
    return { expected, collected, outstanding: expected > collected ? expected - collected : 0n, estimatedMargin: expected - input.driverCost - input.otherCosts, realizedMargin: collected - input.driverCost - input.otherCosts, driverObligation: input.driverCost - paid };
}
export function communityMessage(date: string, stops: RouteStop[]) {
    const pickups = stops.filter(s => s.kind === 'pickup');
    const last = stops.at(-1);
    return `MAHIMAPS — SHARED TAXI REQUEST\n\nDate: ${date}\nRoute: ${pickups[0]?.town ?? ''} to ${last?.town ?? ''}\n\nPickup stops:\n${pickups.map((s, i) => `${i + 1}. ${s.town} — ${s.passengers} passenger${s.passengers === 1 ? '' : 's'}.`).join('\n')}\n\nTotal passengers: ${pickups.reduce((a, s) => a + s.passengers, 0)}.\nLuggage: ${pickups.reduce((a, s) => a + s.smallLuggage + s.largeLuggage, 0)} bags.\n\nAvailable drivers, please contact MahiMaps with your vehicle details and expected price.`;
}
export function formatMoney(amount: number | string, currency = 'LKR') { return exactMoney(amount,currency); }
export function displayTime(value: string) { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); }
export function safeReturn(value: unknown, fallback = '/account') { return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !/[\\\r\n]/.test(value) && !value.startsWith('/api/') ? value : fallback; }
