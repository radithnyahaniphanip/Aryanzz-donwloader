# Shiro standalone: skills from Downloader

Type `Daftar skill` or `/skills` for the available guides. Use one guide per turn:
`/skill gsap_animation: Rancang animasi masuk untuk kartu`.

The 13 entries use first-party guidance from Downloader's
`src/ai-tool-config.js`. See [the upstream attribution and scope](../docs/AI-SKILL-LIBRARY.md).
The conversational style and brief patterns come from
`src/shiro-natural-style.js` and `src/shiro-native-planning.js`. See the
[Humanizer attribution](../docs/third-party/humanizer.md).

Guides do not install engines, execute external tools, connect accounts, or
carry over private account settings. Lists are served without inference; a
valid invocation uses the existing Shiro model, subject to its usual limits.
