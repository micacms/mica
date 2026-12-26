#ifndef MICA_TIMEOUTS_H
#define MICA_TIMEOUTS_H

/** Not in the original: Swift cannot call `git_libgit2_opts`. How many milliseconds libgit2 waits for a connection, and for an answer. */
int mica_set_timeouts(int connect, int answer);

#endif
