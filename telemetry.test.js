'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { tenantOf, serviceVersionResource } = require('./telemetry.cjs');

const TENANT = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

test('the tenant of a request is the Guid that opens its path', () => {
  assert.equal(tenantOf(`/${TENANT.toUpperCase()}/jobs`), TENANT);
});

test('a path without a tenant falls back to the tenant of the process', () => {
  process.env.TENANT_ID = TENANT;
  try {
    assert.equal(tenantOf('/jobs'), TENANT);
  } finally {
    delete process.env.TENANT_ID;
  }
});

test('the service version is the release the image was built with, and none without one', () => {
  process.env.BUILD_VERSION = '1.2.3';
  try {
    assert.equal(serviceVersionResource().attributes['service.version'], '1.2.3');
  } finally {
    delete process.env.BUILD_VERSION;
  }
  assert.equal(serviceVersionResource().attributes['service.version'], undefined);
});
