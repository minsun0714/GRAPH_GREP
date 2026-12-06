---
version: 1
slug: "components-graph-sessiongraph-tsx"
primary_target: "components/graph/SessionGraph.tsx"
related_targets: ["components/chat/ChatWorkspace.tsx"]
---

# Session graph extension
Mode: Operate / Read. Existing authenticated learning workspace, not a redesign.

## Direction contract
THESIS: Keep the conversation readable while its concepts become navigable. No dashboard cards or automatic camera jumps.
OWN-WORLD: Inherit GraphGrep v0.1, Pretendard, white surfaces, subdued green ground, thin borders and teal selection. Preserve existing fonts and chat behavior.
STORY: Ask, read the completed answer, watch extraction status, then select a real concept. Errors retain the prior graph and offer manual retry. Global edits require informed confirmation.
FIRST VIEWPORT: Existing session history left, conversation center, graph to the right on desktop. Graph heading and extraction status precede the canvas. Selection detail appears below it. Mobile uses user-approved conversation/graph switching and preserves input.
FORM: seed: none (pinned). User: “기존 디자인·Pretendard·채팅 동작을 유지해”, confirmed desktop side-by-side/mobile switching. This is a narrow extension, not a new visual identity.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Evidence and constraints
Toss visual-style §3.3 map simplification: leave canvas space for relationships; §5.12 long waits: do not block continued chat. Error writing §1.3–1.4: explain recovery inline, protect destructive actions with dialog. Accessibility §2.1: name controls and expose state. Exact palette, spacing and sizes: 아티클에 근거 없음, inherited from DESIGN.md.
No generated raster assets. No wiki content fabrication. API tests here mock responses, not backend completion proof.

## Approved graph redesign — 2026-12-06
User chose adaptive structure and whole-graph scope including nodes/mobile. Preserve the surrounding GraphGrep identity and chat; replace topology-blind slots, fixed-side plumbing edges and repeated missing-wiki badges. First render: directed layers for DAGs, radial for a universal hub, ring for cycles/undirected groups, separate disconnected components. Incremental changes preserve coordinates and camera. Nodes are compact text anchors; labels are Korean; ports follow relative geometry; a quiet canvas replaces the dot field. Bottom navigation keeps mobile header space for content. No token or dependency changes, no fabricated wiki.
