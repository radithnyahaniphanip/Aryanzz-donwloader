# Extended engine validation — 2026-12-13

- Phoneme mode: `python match_duration.py reference.mp4 storyboard.json output.mp4 --style 3d --voice espeak-phoneme`. Requires libespeak, Python/NumPy/Pillow/FFmpeg. eSpeak generates PCM and phoneme event times in the same synthesis call; seven basic viseme shapes follow those events, with approximate tempo correction if necessary. Tested 4-second reference with 2 scenes: H.264 4.000000 s, AAC 4.010667 s. Speech remains synthetic; no neural facial rig or visual quality guarantee.
- Surface material prototype: `python render_scene3d.py storyboard.json output.mp4`. Stylized quad texture variations, not realistic PBR. One 540x960 textured frame and the 4-second phoneme render tested.
- Backend runtime test: `node fullstack-smoke.mjs` on Node 22. Actual loopback HTTP + in-memory SQLite CRUD, invalid input and missing-row tests passed. Trusted fixture only, not a sandbox or arbitrary generated-project runner.
- Wan adapter: `python wan_worker.py --repo /owner/wan --checkpoint /owner/weights --check`. No CUDA in test environment, no checkpoints installed; real inference untested. It is not connected to the duration-matching planner.
- Piper: existing optional adapter retained. Package installation was unavailable in the test environment. No neural voice test or voice model installation claimed.
- Production: isolated GitHub branch only; no server, billing, deployment or public endpoint changes. Prior 99-second duration-matching test remains the longest verified render. User-provided media and local output are not committed.

Do not launch untrusted projects or media on an owner-privileged host. Integrate only after authenticated queue, durable job storage, isolated render/build workers, real model checks and budget/compute limits are configured. No claim of unlimited free public capacity.
