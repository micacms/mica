#ifndef MICA_TRANSPORT_H
#define MICA_TRANSPORT_H

#include <stddef.h>
#include "git2.h"

/** One command on the Git host, as the app runs it. Each function gets the payload of the remote's callbacks, and gives a negative number for an error. */
typedef struct {
	/** `service` is `git-upload-pack` or `git-receive-pack`. `asks`: Git wants to know which branches there are. Over HTTPS, the rest is a command of its own. */
	int (*start)(void *payload, const char *url, const char *service, int asks);
	/** Waits for data. Gives 0 at the end. */
	ptrdiff_t (*read)(void *payload, char *buffer, size_t size);
	int (*write)(void *payload, const char *data, size_t size);
	void (*stop)(void *payload);
	/** Git can close a connection later than the action that opened it: it needs the payload from `keep` to `drop`. */
	void (*keep)(void *payload);
	void (*drop)(void *payload);
} mica_commands;

/** Before the first connection. */
void mica_use_commands(mica_commands commands);

/** For `git_remote_callbacks.transport`: Git talks with the host through these commands. */
int mica_transport(git_transport **out, git_remote *owner, void *payload);

#endif
