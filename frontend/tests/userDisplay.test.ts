import assert from 'node:assert/strict';
import { getUserAvatarPhoto, getUserDisplayName, getUserInitial } from '../src/utils/userDisplay';

// 1. Direct fullName -> first uppercase initial ("Chetan" -> "C")
assert.equal(getUserInitial({ fullName: 'Chetan', phone: '9876543210' }), 'C');
assert.equal(getUserInitial({ fullName: '  chetan sharma  ', phone: '9876543210' }), 'C');

// 2. Profile nested fullName / ownerFullName
assert.equal(
  getUserInitial({ phone: '9876543210', profile: { fullName: 'Chetan Verma' } }),
  'C'
);
assert.equal(
  getUserInitial({ phone: '9876543210', profile: { ownerFullName: 'Chetan Patel' } }),
  'C'
);

// 3. Generic placeholder names should NOT shadow real email local-part initial
assert.equal(
  getUserInitial({ fullName: 'Customer', email: 'chetan@gmail.com', phone: '9876543210' }),
  'C'
);

// 4. Phone-only account must NOT display a phone digit like "9" as user avatar initial
assert.equal(getUserInitial({ phone: '9876543210' }), 'V');
assert.equal(getUserDisplayName({ fullName: '  Chetan Kumar ' }), 'Chetan Kumar');

// 5. String overload (used by ProfileMenuLayout)
assert.equal(getUserInitial('Chetan'), 'C');
assert.equal(getUserInitial('Vitlojas Customer', 'chetan.patel@gmail.com'), 'C');

// 6. Photo URL sanitization
assert.equal(getUserAvatarPhoto({ photo: '   ', profile: { photo: 'null' } }), null);
assert.equal(
  getUserAvatarPhoto({ profile: { profilePhotoDocId: 'abc-123' } }),
  'http://localhost:5000/api/v1/documents/profile-photo/abc-123'
);
assert.equal(
  getUserAvatarPhoto({ photo: '/api/v1/documents/profile-photo/xyz' }),
  'http://localhost:5000/api/v1/documents/profile-photo/xyz'
);
assert.equal(
  getUserAvatarPhoto({ photo: 'https://vitlojas.com/avatar.jpg' }),
  'https://vitlojas.com/avatar.jpg'
);

console.log('✓ PASS: frontend userDisplay avatar initials unit tests');
