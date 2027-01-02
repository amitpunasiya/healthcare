import assert from 'node:assert/strict';
import { currentISTMinutes, parseTimeSlotMinutes, todayISTDate, validateBookingDateTimeIST } from '../src/utils/bookingUtils';

// Fixed reference instant: 2027-01-02T09:00:00Z == 2027-01-02 14:30 IST
const fixedNow = new Date('2027-01-02T09:00:00.000Z');
assert.equal(todayISTDate(fixedNow), '2027-01-02');
assert.equal(currentISTMinutes(fixedNow), 14 * 60 + 30);

// 12-hour and 24-hour parsing
assert.equal(parseTimeSlotMinutes('09:30'), 9 * 60 + 30);
assert.equal(parseTimeSlotMinutes('02:30 PM'), 14 * 60 + 30);
assert.equal(parseTimeSlotMinutes('12:00 AM'), 0);
assert.equal(parseTimeSlotMinutes('12:00 PM'), 12 * 60);
assert.equal(parseTimeSlotMinutes('25:99'), null);

// Past date rejected
assert.equal(validateBookingDateTimeIST('2027-01-01', '18:00', fixedNow).valid, false);
assert.equal(validateBookingDateTimeIST('2020-01-01', '10:00', fixedNow).valid, false);

// Same day past/current slot in IST rejected
assert.equal(validateBookingDateTimeIST('2027-01-02', '14:00', fixedNow).valid, false);
assert.equal(validateBookingDateTimeIST('2027-01-02', '14:30', fixedNow).valid, false);
assert.equal(validateBookingDateTimeIST('2027-01-02', '02:00 PM', fixedNow).valid, false);

// Same day future slot in IST allowed
assert.equal(validateBookingDateTimeIST('2027-01-02', '14:31', fixedNow).valid, true);
assert.equal(validateBookingDateTimeIST('2027-01-02', '05:00 PM', fixedNow).valid, true);

// Future date allowed
assert.equal(validateBookingDateTimeIST('2027-01-03', '07:00', fixedNow).valid, true);

// Invalid date format / impossible date rejected
assert.equal(validateBookingDateTimeIST('02-01-2027', '16:00', fixedNow).valid, false);
assert.equal(validateBookingDateTimeIST('2027-02-30', '16:00', fixedNow).valid, false);

// Midnight UTC rollover check: 2027-01-02T20:00:00Z == 2027-01-03 01:30 IST
const rolloverNow = new Date('2027-01-02T20:00:00.000Z');
assert.equal(todayISTDate(rolloverNow), '2027-01-03');
assert.equal(validateBookingDateTimeIST('2027-01-02', '23:00', rolloverNow).valid, false);
assert.equal(validateBookingDateTimeIST('2027-01-03', '01:00', rolloverNow).valid, false);
assert.equal(validateBookingDateTimeIST('2027-01-03', '02:00', rolloverNow).valid, true);

console.log('[PASS] istDateTimeValidation.test.ts — all IST date/time slot assertions passed!');
