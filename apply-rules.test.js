'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { validateApplication, validateCvFile, describeApplyError } = require('./public/js/apply-rules.js');

const valid = {
  first: 'Ana', last: 'Silva', email: 'ana@example.com', phone: '+351 910 000 000',
  linkedin: '', yoe: '', cv: null, terms: true,
};

describe('validateApplication', () => {
  test('accepts a complete application', () => {
    assert.deepEqual(validateApplication(valid), {});
  });

  test('requires name, email, phone and the terms', () => {
    const errors = validateApplication({ ...valid, first: '', last: '', email: '', phone: '', terms: false });
    assert.deepEqual(Object.keys(errors).sort(), ['email', 'first', 'last', 'phone', 'terms']);
  });

  test('enforces the applicant column limits', () => {
    const errors = validateApplication({
      ...valid,
      first: 'a'.repeat(101),
      last: 'b'.repeat(101),
      email: `${'c'.repeat(250)}@example.com`,
      phone: '1'.repeat(51),
      linkedin: `https://linkedin.com/in/${'d'.repeat(2048)}`,
    });
    assert.deepEqual(Object.keys(errors).sort(), ['email', 'first', 'last', 'linkedin', 'phone']);
    assert.match(errors.first, /100 characters/);
    assert.deepEqual(validateApplication({ ...valid, first: 'a'.repeat(100), last: 'b'.repeat(100) }), {});
  });

  test('checks the email format and an https LinkedIn address', () => {
    assert.ok(validateApplication({ ...valid, email: 'ana@example' }).email);
    assert.ok(validateApplication({ ...valid, linkedin: 'http://linkedin.com/in/ana' }).linkedin);
    assert.ok(validateApplication({ ...valid, linkedin: 'javascript:alert(1)' }).linkedin);
    assert.deepEqual(validateApplication({ ...valid, linkedin: 'https://linkedin.com/in/ana' }), {});
  });

  test('accepts whole years of experience from 0 to 50', () => {
    assert.deepEqual(validateApplication({ ...valid, yoe: '0' }), {});
    assert.ok(validateApplication({ ...valid, yoe: '51' }).yoe);
    assert.ok(validateApplication({ ...valid, yoe: '2.5' }).yoe);
  });
});

describe('validateCvFile', () => {
  test('accepts PDF, DOC and DOCX up to 5 MB', () => {
    assert.equal(validateCvFile({ name: 'cv.PDF', size: 1000 }), null);
    assert.equal(validateCvFile({ name: 'cv.doc', size: 1000 }), null);
    assert.equal(validateCvFile({ name: 'cv.docx', size: 5 * 1024 * 1024 }), null);
  });

  test('refuses other types and larger files', () => {
    assert.match(validateCvFile({ name: 'cv.html', size: 1000 }), /PDF, DOC or DOCX/);
    assert.match(validateCvFile({ name: 'cv.pdf', size: 5 * 1024 * 1024 + 1 }), /5 MB/);
  });
});

describe('describeApplyError', () => {
  test('marks the field the server named', () => {
    const described = describeApplyError(400, { error: 'Email too long', field: 'Email' });
    assert.equal(described.field, 'email');
    assert.ok(described.fieldMessage);
    assert.doesNotMatch(described.message, /too long/);
  });

  test('never shows the server text', () => {
    const internal = 'duplicate key value violates unique constraint "applicants_pkey"';
    for (const status of [400, 409, 500, 502]) {
      assert.doesNotMatch(describeApplyError(status, { error: internal }).message, /constraint/);
    }
  });

  test('says when the position no longer takes applications', () => {
    assert.match(describeApplyError(409, { error: 'The job is not open for applications', field: 'JobId' }).message, /no longer accepting/);
    assert.doesNotMatch(describeApplyError(409, {}).message, /no longer accepting/);
  });

  test('points a refused consent at the terms checkbox', () => {
    assert.equal(describeApplyError(400, { error: 'Consent required', field: 'GdprConsentGiven' }).field, 'terms');
  });

  test('explains an unreachable server and a CV that is too large', () => {
    assert.match(describeApplyError(0, {}).message, /connection/);
    assert.equal(describeApplyError(413, {}).field, 'cv');
  });
});
