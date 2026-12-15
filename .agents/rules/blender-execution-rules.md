---
trigger: model_decision
description: Enforce asking whether to execute live in Blender via MCP and verify changes with viewport screenshots on any Blender-related request.
---

# Blender Execution & Viewport Verification Rule

Whenever a request involves Blender (modeling, rigging, weight painting, animations, poses, shaders, or `.glb`/`.fbx` exports):

1. **Ask Before Acting:** Do NOT just paste a standalone Python script and stop. First ask:
   *"Do you want me to run this live in Blender via MCP and verify it with viewport screenshots, or only output the script?"*
2. **Execute & Verify When Confirmed:** If the user chooses live execution (or explicitly asks to run it in Blender):
   - Execute the changes directly through the connected Blender MCP tools instead of only printing code.
   - Capture Blender viewport screenshots from multiple angles (**Front**, **Right Side**, and **3/4**) across key frames/states.
   - Inspect the screenshots for mesh clipping, inverted joint bends, floating feet, or incorrect orientation (`+Y` up, `+Z` forward), and iterate until the viewport matches the request before finishing.
