import assert from 'node:assert/strict';
import { v4 as uuidv4 } from 'uuid';
import { NotificationEventConsumer } from '../src/services/notificationEventConsumer';

async function run() {
  const userId = uuidv4();
  const emitted: Array<{ userId: string; event: string; payload: any }> = [];
  const createdNotifs: any[] = [];

  const fakePrisma: any = {
    notification: {
      create: async ({ data }: { data: any }) => {
        const row = { id: uuidv4(), ...data, read: false, createdAt: new Date() };
        createdNotifs.push(row);
        return row;
      },
    },
    notificationPreference: {
      findUnique: async () => ({ pushEnabled: false }),
    },
    deviceToken: {
      findMany: async () => [],
    },
  };

  const fakeDelivery: any = {
    enqueue: async () => {},
  };

  const fakeSocket: any = {
    emitToUser: (uid: string, event: string, payload: any) => {
      emitted.push({ userId: uid, event, payload });
    },
    emitToBooking: () => {},
  };

  const consumer = new NotificationEventConsumer(fakePrisma, fakeDelivery, fakeSocket, '');
  const res = await consumer.handleEvent({
    eventId: uuidv4(),
    eventType: 'directory.user.verified',
    aggregateId: userId,
    producer: 'directory-service',
    occurredAt: new Date().toISOString(),
    payload: {
      userId,
      role: 'PROVIDER',
      verificationStatus: 'VERIFIED',
      rejectionReason: null,
    },
  });

  assert.equal(res.processed, true);
  assert.equal(createdNotifs.length, 1);
  assert.equal(createdNotifs[0].type, 'ACCOUNT_VERIFIED');
  assert.ok(emitted.some((e) => e.userId === userId && e.event === 'notification:new'));
  const liveVerifyEvent = emitted.find((e) => e.userId === userId && e.event === 'user:verification_updated');
  assert.ok(liveVerifyEvent, 'Must emit user:verification_updated socket event even without bookingId');
  assert.equal(liveVerifyEvent.payload.verificationStatus, 'VERIFIED');

  console.log('✓ PASS: verificationRealtimeUnit tests (directory.user.verified -> live Socket.IO event)');
}

run().catch((err) => {
  console.error('✗ FAIL: verificationRealtimeUnit tests:', err);
  process.exit(1);
});
