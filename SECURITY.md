# Security Policy

## Supported versions

Only the latest commit of the default branch, which is what is deployed,
receives security fixes.

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues,
discussions or pull requests.**

Report them privately using GitHub's
[private vulnerability reporting](https://github.com/progressive-web-office/github-relay/security/advisories/new)
(GitHub Security Advisories, "GHSA"). Please include:

- the affected commit,
- a description of the issue and its impact,
- the requests that show it (without any real token),
- any suggested fix.

## Disclosure process

1. We acknowledge your report within **7 days**.
2. We investigate, confirm the issue and assess its severity (CVSS).
3. A fix is prepared in a private fork attached to the draft advisory.
4. A GitHub Security Advisory (GHSA) is published together with the fix,
   and a CVE is requested through GitHub when appropriate.
5. Reporters are credited in the advisory unless they prefer otherwise.

We aim to publish fixes within **90 days** of the report.

## Scope

The relay forwards the two requests of GitHub's device flow for one GitHub
App, from the origins of Progressive Web Office. Issues of particular
interest include:

- any way to make it forward a request to another address, for another
  application, or with other fields than those of the device flow (an open
  proxy);
- any way for another site to read its answers (CORS);
- any record of a token, a device code or a request body, by the relay or
  by its configuration;
- any way to obtain a token without the user's approval on github.com.
