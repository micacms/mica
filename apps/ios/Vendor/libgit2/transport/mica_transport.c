#include "mica_transport.h"

#include <stdlib.h>
#include <string.h>
#include "git2/sys/transport.h"

static mica_commands commands;

void mica_use_commands(mica_commands new_commands) { commands = new_commands; }

/* Git asks for the references. Over SSH it goes on in the same command, and over HTTPS each question is a new one: one stream at a time. */
typedef struct {
	git_smart_subtransport parent;
	git_smart_subtransport_stream stream;
	void *payload;
	int is_running;
	int is_web;
} connection;

static void stop(connection *self) {
	if (self->is_running) commands.stop(self->payload);
	self->is_running = 0;
}

static connection *of(git_smart_subtransport_stream *stream) { return (connection *)stream->subtransport; }

static int stream_read(git_smart_subtransport_stream *stream, char *buffer, size_t size, size_t *count) {
	ptrdiff_t found = commands.read(of(stream)->payload, buffer, size);
	*count = found < 0 ? 0 : (size_t)found;
	return found < 0 ? -1 : 0;
}

static int stream_write(git_smart_subtransport_stream *stream, const char *data, size_t size) {
	return commands.write(of(stream)->payload, data, size) < 0 ? -1 : 0;
}

static void stream_free(git_smart_subtransport_stream *stream) { stop(of(stream)); }

static int action(git_smart_subtransport_stream **out, git_smart_subtransport *parent, const char *url, git_smart_service_t service) {
	connection *self = (connection *)parent;
	int asks = service == GIT_SERVICE_UPLOADPACK_LS || service == GIT_SERVICE_RECEIVEPACK_LS;
	int fetches = service == GIT_SERVICE_UPLOADPACK_LS || service == GIT_SERVICE_UPLOADPACK;
	if (asks || self->is_web) {
		stop(self);
		if (commands.start(self->payload, url, fetches ? "git-upload-pack" : "git-receive-pack", asks) < 0) return -1;
		self->is_running = 1;
	}
	if (!self->is_running) return -1;
	*out = &self->stream;
	return 0;
}

static int close_connection(git_smart_subtransport *parent) {
	stop((connection *)parent);
	return 0;
}

static void free_connection(git_smart_subtransport *parent) {
	void *payload = ((connection *)parent)->payload;
	stop((connection *)parent);
	free(parent);
	commands.drop(payload);
}

static int make(git_smart_subtransport **out, void *payload, int is_web) {
	connection *self = calloc(1, sizeof(connection));
	if (!self) return -1;
	self->is_web = is_web;
	self->parent.action = action;
	self->parent.close = close_connection;
	self->parent.free = free_connection;
	self->stream.subtransport = &self->parent;
	self->stream.read = stream_read;
	self->stream.write = stream_write;
	self->stream.free = stream_free;
	self->payload = payload;
	commands.keep(payload);
	*out = &self->parent;
	return 0;
}

static int make_shell(git_smart_subtransport **out, git_transport *owner, void *payload) {
	(void)owner;
	return make(out, payload, 0);
}

static int make_web(git_smart_subtransport **out, git_transport *owner, void *payload) {
	(void)owner;
	return make(out, payload, 1);
}

int mica_transport(git_transport **out, git_remote *owner, void *payload) {
	const char *url = git_remote_url(owner);
	int is_web = url && strncmp(url, "http", 4) == 0;
	git_smart_subtransport_definition definition = {is_web ? make_web : make_shell, is_web, payload};
	return git_transport_smart(out, owner, &definition);
}
