const assert = require('node:assert/strict');
const E = require('../src/10-engine.js');
const P = require('../src/80-plugin.js');

const plan = E.buildPlan({ target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000 });
assert.ok(P.deterministicNotes(plan).includes('PRELIMINARY ESTIMATE'));
assert.ok(P.deterministicNotes(plan).includes('NOT CONSTRUCTION-APPROVED'));
assert.ok(P.makeNotesPrompt(plan).includes('13S3P'));
assert.ok(P.makeNotesPrompt(plan).includes('capacity_ah'));
assert.equal(P.classifyError(new Error('series_count must be an integer')), 'INVALID_INPUT');
assert.equal(P.classifyError(new Error('boom')), 'DESIGN_INVALID');
assert.equal(E.validatePackCompat([[3440, 3417], [100, 90]], 100, 50, 2).valid, false);
assert.match(E.validatePackCompat([[3440, 3417], [100, 90]], 100, 50, 2).message, /exceeds/);
assert.equal(E.validatePackCompat([[3440, 3417, 3400], [100, 90]], 100, 5000, 2).valid, false);
assert.match(E.validatePackCompat([[3440, 3417, 3400], [100, 90]], 100, 5000, 2).message, /Non-uniform/);

async function run() {
  let captured = null;
  const fakeHost = { send: async (req) => { captured = req; return { ok: true, op: 'write', path: req.path, bytes: 3 }; } };
  const res = await P.writeArtifact({ callId: 'call1' }, 'workdir', 'out', { name: 'a.txt', binary: false, content: 'abc' }, fakeHost);
  assert.equal(res.path, 'out/a.txt');
  assert.equal(captured.root, 'workdir');
  assert.equal(captured.callId, 'call1');
  assert.equal(captured.content, 'abc');
  await P.writeArtifact({ callId: 'call2' }, 'workdir', 'out', { name: 'b.bin', binary: true, content: [65, 66] }, fakeHost);
  assert.equal(captured.encoding, 'base64');
  assert.equal(captured.content, Buffer.from([65, 66]).toString('base64'));

  // Full handler integration via register(): hello, invalid input, and package export with mocked fs.
  let handler = null;
  const sent = [];
  const host = {
    onHostMessage: (fn) => { handler = fn; },
    send: async (req) => {
      sent.push(req);
      if (req.type === 'fs-request' && req.op === 'list') return { ok: false, message: 'unsupported' };
      if (req.type === 'fs-request' && req.op === 'write') return { ok: true, path: req.path, bytes: (req.content || '').length };
      return { ok: true };
    }
  };
  P.register(host);
  assert.equal(typeof handler, 'function');
  await handler({ type: 'tool-call', callId: 'c1', tool: 'hello', args: {} });
  assert.equal(sent[sent.length - 1].ok, true);
  await handler({ type: 'tool-call', callId: 'c2', tool: 'pack_cells', args: {} });
  assert.equal(sent[sent.length - 1].ok, false);
  assert.equal(sent[sent.length - 1].errorCode, 'INVALID_INPUT');
  await handler({ type: 'tool-call', callId: 'c3', tool: 'build_battery_package', args: { target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000, output_subdir: 'x' } });
  const last = sent[sent.length - 1];
  assert.equal(last.type, 'tool-result');
  assert.equal(last.callId, 'c3');
  assert.equal(last.ok, true);
  assert.equal(last.result.files.length, 13);
  assert.equal(last.result.output.directory, 'x');
  console.log('80-plugin tests passed');
}
run().catch(e => { console.error(e); process.exit(1); });
