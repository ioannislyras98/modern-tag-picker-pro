# Security Policy

## Supported versions

Security fixes are applied to the latest code on `main`. Pre-release builds and older copied solution packages are not supported separately.

## Reporting a vulnerability

Do not disclose a suspected vulnerability in a public issue, discussion, pull request, or sample Dataverse environment.

Use the repository's **Security → Report a vulnerability** private-reporting flow when available. If private reporting is unavailable, contact the maintainer privately through the repository owner profile before sharing technical details. Include the affected version/commit, impact, reproduction steps, and any suggested mitigation. Do not include credentials, tenant data, environment URLs containing sensitive identifiers, or personal data.

The maintainer aims to acknowledge reports within seven days, then validate the impact and coordinate an appropriate fix and disclosure timeline. Reporters will be credited if requested.

## Scope notes

The Text Mode MVP stores JSON in the configured Dataverse column and does not make Web API calls. Dataverse permissions, data-loss prevention policies, environment security, and solution-import privileges remain the responsibility of the deploying organization.
