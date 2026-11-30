// Default fast-check run count: 100 locally, 1000 in CI. An explicit FC_NUM_RUNS wins.
process.env['FC_NUM_RUNS'] ??= process.env['CI'] ? '1000' : '100';
