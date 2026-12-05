'use strict';

// Traces and metrics to the node agent when OTEL_EXPORTER_OTLP_ENDPOINT is set, like the logs of logger.cjs.
// Required before express, so the instrumentation sees it load. The only identifier on a span is the tenant (`tenant.id`).
const { context, trace, metrics } = require('@opentelemetry/api');
const { AsyncLocalStorageContextManager } = require('@opentelemetry/context-async-hooks');
const { OTLPMetricExporter } = require('@opentelemetry/exporter-metrics-otlp-proto');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-proto');
const { registerInstrumentations } = require('@opentelemetry/instrumentation');
const { ExpressInstrumentation } = require('@opentelemetry/instrumentation-express');
const { HttpInstrumentation } = require('@opentelemetry/instrumentation-http');
const { RuntimeNodeInstrumentation } = require('@opentelemetry/instrumentation-runtime-node');
const { UndiciInstrumentation } = require('@opentelemetry/instrumentation-undici');
const {
  defaultResource,
  detectResources,
  emptyResource,
  envDetector,
  resourceFromAttributes,
  serviceNameEnvDetector,
} = require('@opentelemetry/resources');
const { MeterProvider, PeriodicExportingMetricReader } = require('@opentelemetry/sdk-metrics');
const { BatchSpanProcessor, TracerProvider } = require('@opentelemetry/sdk-trace');

const PROBE_PATHS = /^\/(health|healthz)(\/|$)/;
const TENANT_IN_PATH = /^\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\/|$)/i;

/** The tenant of a request: the Guid that opens the path (job pages), else the tenant the process serves (booking page). */
function tenantOf(url) {
  const fromPath = TENANT_IN_PATH.exec(url ?? '');
  return fromPath ? fromPath[1].toLowerCase() : process.env.TENANT_ID || undefined;
}

/** The release of the image, from `BUILD_VERSION` (set by the image build); nothing when the image has none. */
function serviceVersionResource() {
  const version = process.env.BUILD_VERSION;
  return version ? resourceFromAttributes({ 'service.version': version }) : emptyResource();
}

function start() {
  if (!process.env.OTEL_EXPORTER_OTLP_ENDPOINT) return;

  const resource = defaultResource()
    .merge(detectResources({ detectors: [envDetector, serviceNameEnvDetector] }))
    .merge(serviceVersionResource());
  const tracerProvider = new TracerProvider({
    resource,
    spanProcessors: [new BatchSpanProcessor({ exporter: new OTLPTraceExporter() })],
  });
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  trace.setGlobalTracerProvider(tracerProvider);
  metrics.setGlobalMeterProvider(
    new MeterProvider({ resource, readers: [new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter() })] }),
  );

  registerInstrumentations({
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (request) => PROBE_PATHS.test(request.url ?? ''),
        applyCustomAttributesOnSpan: (span, request) => {
          const tenantId = tenantOf(request.url);
          if (tenantId) span.setAttribute('tenant.id', tenantId);
          // A query string can carry a token or an e-mail address; the path is enough to find a request.
          span.setAttribute('url.query', '');
        },
      }),
      new ExpressInstrumentation(),
      new UndiciInstrumentation(),
      new RuntimeNodeInstrumentation(),
    ],
  });
}

start();

module.exports = { tenantOf, serviceVersionResource };
