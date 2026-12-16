// Production releases can only be published by the verified tag workflow.
process.stderr.write('release_legacy_publisher_disabled\n');
process.exitCode = 1;
