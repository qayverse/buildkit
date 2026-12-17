# Memory and resource management

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

Define ownership and disposal for timers, listeners, subscriptions, observers, streams, requests, temp files, DB connections, jobs, workers and large buffers. Cancel obsolete async work and fence late responses. Bound caches, queues, uploads, table/AST sizes and computation. Release streams/buffers and remove temporary resources on success/error/cancel/shutdown. Test repeated mounts/unmounts, navigation, long sessions, sustained traffic and worker retries; compare heap/RSS and connection counts after warm-up and cleanup. A stable short test is not proof of no leaks.
