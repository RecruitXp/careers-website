'use strict';

const { test, describe } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { validateApplication, validateCvFile, applicationFields, describeApplyError } = require('./public/js/apply-rules.js');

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

describe('cover letter', () => {
  test('is optional and takes up to 10000 characters', () => {
    assert.deepEqual(validateApplication({ ...valid, cover: '' }), {});
    assert.deepEqual(validateApplication({ ...valid, cover: 'a'.repeat(10000) }), {});
    assert.match(validateApplication({ ...valid, cover: 'a'.repeat(10001) }).cover, /10000 characters/);
  });

  test('marks its field when the server refuses it', () => {
    assert.equal(describeApplyError(400, { field: 'CoverLetter' }).field, 'cover');
  });
});

describe('applicationFields', () => {
  const everything = {
    jobId: 'job-1', first: 'Ana', last: 'Silva', email: 'ana@example.com', phone: '910000000',
    position: 'Engineer', company: 'Acme', city: 'Porto', country: 'Portugal', yoe: '5',
    linkedin: 'https://linkedin.com/in/ana', cover: 'I would like to join.', relocate: true, skills: ['SQL'],
  };

  test('sends every value the candidate filled in, the cover letter included', () => {
    assert.deepEqual(Object.fromEntries(applicationFields(everything)), {
      JobId: 'job-1', FirstName: 'Ana', LastName: 'Silva', Email: 'ana@example.com', Phone: '910000000',
      CurrentJobTitle: 'Engineer', CurrentCompany: 'Acme', City: 'Porto', Country: 'Portugal', YearsOfExperience: '5',
      LinkedInUrl: 'https://linkedin.com/in/ana', CoverLetter: 'I would like to join.', WillingToRelocate: 'true',
      Skills: '["SQL"]', GdprConsentGiven: 'true',
    });
  });

  test('leaves out the optional fields that are empty', () => {
    const names = applicationFields({ jobId: 'job-1', first: 'Ana', last: 'Silva', email: 'a@example.com', phone: '9', cover: '', relocate: false, skills: [] })
      .map(([name]) => name);
    assert.deepEqual(names, ['JobId', 'FirstName', 'LastName', 'Email', 'Phone', 'GdprConsentGiven']);
  });

  test('job.js reads every input of the form', () => {
    const html = fs.readFileSync(path.join(__dirname, 'public/job.html'), 'utf8');
    const script = fs.readFileSync(path.join(__dirname, 'public/js/job.js'), 'utf8');
    const submit = script.slice(script.indexOf("'submit', function"));
    const ids = [...html.matchAll(/<(?:input|textarea|select)\s+id="(f-[\w-]+)"/g)].map((match) => match[1]);

    assert.ok(ids.includes('f-cover'));
    // The skill input only feeds the list of skills.
    const unread = ids.filter((id) => id !== 'f-skill-input' && !submit.includes(`'${id}'`));
    assert.deepEqual(unread, []);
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
