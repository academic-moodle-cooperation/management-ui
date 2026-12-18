# Backend configuration

For Opencast admins. Afterwards you'll have the server-side settings in place — the workflows and publication channels the server uses when the UI changes a video.

The `management-ui-graphql` bundle reads one OSGi configuration, PID **`org.opencastproject.mui`**. A deployment sets it the ordinary Opencast way, in `$OPENCAST_HOME/etc/org.opencastproject.mui.cfg`. Nothing here lives in the UI's [`config.json`](./configure.md) — these values decide what the *server* does when the UI asks it to.

::: danger That file replaces the whole configuration — it does not merge
A `.cfg` supplies the **entire** dictionary for its PID. Keys you leave out are not "kept at the shipped value"; they fall back to the Java metatype's compiled-in default. A `.cfg` containing nothing but, say, `thumbnail.flavor` therefore resets the other keys to those compiled-in values, which may differ from what you had set. **Always write all five keys.** Start from the block in [Set it explicitly](#set-it-explicitly).
:::

## The five keys

| Key | Default | What it decides |
|---|---|---|
| `republish.workflow.id` | `republish-metadata` | The workflow started after a metadata or ACL update, so the change reaches the publication channels |
| `thumbnail.channel.id` | `engage-player` | The publication channel searched for a video's thumbnail |
| `thumbnail.flavor` | `*/search+preview` | The attachment flavor picked as the thumbnail inside that channel |
| `publication.channel.id` | `engage-player` | The publication channel whose URL the UI offers as a video's player link |
| `managed.acl.order` | `public`, `authenticated`, `private` | The order in which a video's or series' ACL is matched against the organization's managed ACLs — the first name in this list whose entries are all contained in the item's ACL is the one reported |

All five defaults are compiled into the Java metatype ([`MuiConfig.java`](https://github.com/academic-moodle-cooperation/management-ui/blob/HEAD/backend/management-graphql/src/main/java/org/opencastproject/management/graphql/MuiConfig.java)) and apply whenever a key is absent. They are *also* written once into the live configuration by an OSGi configurator resource shipped inside the bundle ([`OSGI-INF/configurator/mui.json`](https://github.com/academic-moodle-cooperation/management-ui/blob/HEAD/backend/management-graphql/src/main/resources/OSGI-INF/configurator/mui.json)). The republish workflow id must name a definition that exists on the server: it is looked up by id when the mutation runs, and the mutation fails if there is none. The republish workflow only starts when the mutation is asked to publish the change, which is what the UI does by default.

## Deleting a video

There is no setting for it. Deleting a video always runs Opencast's own delete and is **irreversible**: the event is removed from the index, and a retract workflow starts when it was published. The user needs write access to the event; with read-only access the delete is refused. [Delete a video](../use/delete-a-video.md) describes what users see. If you want a recoverable copy, keep a backup outside the UI.

::: info Older configurations
Earlier versions had a `trash.workflow.id` key that moved the video into a trash workflow instead of deleting it. It is gone. A `.cfg` that still carries the line is harmless — the key is ignored — but it no longer makes deletion reversible, so remove it.
:::

### Set it explicitly

Write the whole dictionary, every time. This block is the copy-paste starting point — it reproduces the shipped values, so it changes nothing until you edit it.

```properties
# $OPENCAST_HOME/etc/org.opencastproject.mui.cfg
republish.workflow.id=republish-metadata
thumbnail.channel.id=engage-player
thumbnail.flavor=*/search+preview
publication.channel.id=engage-player
managed.acl.order=public,authenticated,private
```

## Applying a change

Karaf picks up a changed `.cfg` while Opencast runs: the component re-activates with the new values and the next GraphQL request uses them. If a change appears to do nothing, check that the file name matches the PID exactly — a typo creates a second, unread configuration instead of an error. Other symptoms: [Troubleshooting](./troubleshooting.md).

::: warning Deleting the `.cfg` is not a revert
The configurator resource is applied **once** and never re-applied — it carries a `:configurator:resource-version` the framework records as done. Removing your `.cfg` therefore does not restore the shipped values; it removes them, and the keys then fall back to the compiled-in defaults. To get the shipped configuration back you have to make the framework process that resource again, which means reinstalling the bundle — touching the JAR in `$OPENCAST_HOME/deploy/` is enough. Prefer editing the full block above over deleting the file.
:::
