# Install

For Opencast admins. Afterwards you'll have Management UI running on your Opencast: the bundles deployed, a config in place, login working.

Throughout this page, `$OPENCAST_HOME` is your Opencast installation directory — the one containing `etc/`, `deploy/`, and `bin/`.

## Prerequisites

On the Opencast host:

- **Opencast 19 or 20, on the newest minor of its major — and the release made for it.** A release reads `<Opencast major>.<Opencast minor>.<release>`: `20.9.2` is built for Opencast 20.9 and runs on 20.9 and every newer 20.x, but not on 20.8 and not on another major, because the OSGi import ranges are fixed at compile time. Each release line (`r/19.x`, `r/20.x`) is built for the newest Opencast minor of its major only; if your Opencast is older, upgrade it within its major first. Note your Opencast version now. More on versions: [Upgrade](./upgrade.md#which-version-am-i-running).
- **The `opencast-plugin-graphql` plugin enabled.** It ships with Opencast but is off by default: in `$OPENCAST_HOME/etc/org.opencastproject.plugin.impl.PluginManagerImpl.cfg` set `opencast-plugin-graphql = on`, then restart Opencast if it was already running.

Only if you build from source, on the machine you build on — it does not have to be the Opencast host:

- **JDK 21 or newer and Maven.** `mvn -version` must report Java 21+. No Maven installed? The repo ships `./mvnw`; substitute it for `mvn` below. Node and pnpm are *not* prerequisites — the root `pom.xml` downloads pinned versions and builds the frontend itself.
- **Network access to the AMC Maven repository** (`https://mvn.academic-moodle-cooperation.org`). Opencast's own artifacts are not on Maven Central; the root `pom.xml` resolves the Opencast parent POM and dependencies from the AMC repository, so you do not have to build Opencast first.

## The artifacts

| Artifact | Built from | What it does |
|---|---|---|
| `management-ui-config` | `backend/management-config/` | Serves `/management-tool/ui/config/plugins.json` and discovers plugin JARs dropped next to it |
| `management-ui-graphql` | `backend/management-graphql/` | Adds the `mui*` GraphQL extensions — **required**: the video and series screens and every mutation depend on them |
| `management-ui-core` | `apps/shell/` | Carries the built SPA and serves it at `/management-ui` (OSGi `Http-Alias`) |
| `management-ui-feature` | `assemblies/management-ui-feature/` | Karaf feature `opencast-management-ui` aggregating the three, for feature-based installs from a Maven repository |

## Build and deploy

**Download the released JARs** from the AMC Maven repository — signed (`.asc` next to each file). Pick the newest release whose first number is your Opencast major; its [GitHub Release](https://github.com/academic-moodle-cooperation/management-ui/releases) names the Opencast version it requires and the plugin API version.

```bash
V=20.9.0   # ← the release for YOUR Opencast, e.g. 19.10.0 for Opencast 19.10
R=https://mvn.academic-moodle-cooperation.org/releases/org/amc/management
for a in management-ui-config management-ui-graphql management-ui-core; do
  curl -fO "$R/$a/$V/$a-$V.jar"
done
cp management-ui-*-"$V".jar "$OPENCAST_HOME/deploy/"
```

For a feature-based install, add that repository to Karaf and install the `opencast-management-ui` feature (`org.amc.management.assemblies:management-ui-feature`).

**Or build from source** — and the build deploys for you when you pass `-DdeployTo`. Check out the release tag: it is the commit with the release poms, built against the Opencast minor the release is made for. A branch carries development poms instead (a `-SNAPSHOT` version, built against the major's Opencast snapshot), and a fresh clone lands on the integration branch, which targets the newest major — bundles built there install but never resolve on an older Opencast.

```bash
git clone https://github.com/academic-moodle-cooperation/management-ui.git
cd management-ui
git checkout v20.9.0         # ← the release tag for YOUR Opencast, e.g. v19.10.0
mvn install -DskipTests -DdeployTo="$OPENCAST_HOME"
```

- **JARs → `$OPENCAST_HOME/deploy/`.** With Opencast running, Karaf hot-loads them — no restart. With Opencast stopped, they load on the next start.
- **Default config → `$OPENCAST_HOME/etc/ui-config/mh_default_org/management-ui/config.json`.** Careful on re-deploys: this copy replaces a `config.json` you have edited unless your file is newer than the one in the checkout. Keep your config in version control.
- **Check that the copy landed.** The deploy step is deliberately non-fatal, so a mistyped `-DdeployTo` still ends in `BUILD SUCCESS` — with the JARs sitting in a directory tree it just created at whatever path you named. Confirm with `ls "$OPENCAST_HOME"/deploy/management-ui-*.jar`.

Without `-DdeployTo` the JARs stay in each module's `target/` — `backend/management-config/target/`, `backend/management-graphql/target/`, and `apps/shell/target/`:

```bash
cp backend/management-config/target/management-ui-config-*.jar \
   backend/management-graphql/target/management-ui-graphql-*.jar \
   apps/shell/target/management-ui-core-*.jar \
   "$OPENCAST_HOME/deploy/"
```

Then create the config file at the path above — start from the shipped default at [`apps/shell/public/ui/config/management-ui/config.json`](../../apps/shell/public/ui/config/management-ui/config.json).

## Point login at your backend

The shipped default sends users to Shibboleth. On a stock Opencast without an identity provider, use the Spring form-login endpoints instead:

```json
{ "auth": { "loginUrl": "/j_spring_security_login", "logoutUrl": "/j_spring_security_logout" } }
```

Users still meet **Opencast's own login page** first: `etc/security/mh_default_org.xml` lists `/management-ui/**` in its `redirectingPathPatterns`, so anonymous requests are redirected to `/login.html` before the SPA can load. That works — after logging in there, they land back in `/management-ui`. To get the shell's own themed form instead, additionally allow anonymous access to `/management-ui/**` in that file. Everything else the config file can do: [Configure](./configure.md).

## Verify

1. Open `https://opencast.example.org/management-ui/` and log in. You land in Management UI, and the sidebar shows the entries the enabled plugins contribute — with the defaults: **Videos**, **Series**, **Upload**.
2. The plugin endpoint answers: `curl -s -u <admin-user> "https://opencast.example.org/management-tool/ui/config/plugins.json"` returns `{"plugins":[]}`. The empty list is correct until you deploy plugin JARs; anonymous requests get HTTP 403, hence the credentials.

If the UI loads but the tables error out, the GraphQL prerequisite above is unmet — every data query goes through `/graphql`. Other symptoms: [Troubleshooting](./troubleshooting.md).
