#include "include/mica_timeouts.h"
#include "include/git2.h"

int mica_set_timeouts(int connect, int answer) {
	int code = git_libgit2_opts(GIT_OPT_SET_SERVER_CONNECT_TIMEOUT, connect);
	return code < 0 ? code : git_libgit2_opts(GIT_OPT_SET_SERVER_TIMEOUT, answer);
}
