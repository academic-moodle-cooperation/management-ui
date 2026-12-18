# Delete a video

For editors and admins removing recordings. Afterwards you'll know what **Delete video** does on your deployment and what the two possible outcomes mean.

The action lives in a video row's **Actions** column — as an icon in the row, or under the **⋮** button when the row has more actions than fit. It is the same for every role: there is no separate "delete permanently" entry, for administrators either.

## Delete video

Available to everyone who may edit the recording, in every status.

1. On **Videos**, choose **Delete video** in the row's *Actions*.
2. Confirm in **Delete video** — *"Are you sure you want to delete the video …?"* — with **Delete**; **Cancel** leaves everything as it was.
3. **The video has been deleted.** in green confirms it, and the row leaves your list.
4. **The video could not be deleted.** in red means nothing was removed — see below.

Deleting is permanent. The recording is removed, not moved to a trash, and an administrator cannot restore it from Opencast's admin interface. If you may need it again, ask whoever [runs the deployment](../operate/backend-config.md) whether a backup exists before you delete.

## If the delete is refused

**Red toast, nothing changes.** You can see the recording but do not have write access to it, or it could not be removed. Reload the list and the recording is still there, exactly as before — nothing was deleted. Ask the recording's owner or an administrator to give you write access.

Deleting is never blocked by a recording's [status](./status-reference.md) — you can remove one while it is still processing.
