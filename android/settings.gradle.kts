// Censor by Mimi source guide: Gradle configuration for the Android multi-project build; coordinates SDK, plugins, and dependencies used by the standalone VPN client.
pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }
rootProject.name = "CensorByMimiAndroid"
include(":app")
