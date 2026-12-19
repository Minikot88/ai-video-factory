"""Called only for a user-authorized local Blender render."""

import sys
from pathlib import Path

import bpy


def main():
    output, width, height, fps, count = sys.argv[sys.argv.index("--") + 1:]
    scene = bpy.context.scene
    if scene.camera is None:
        raise ValueError("The authored Blender scene needs an active camera")

    output = Path(output)
    render = scene.render
    render.resolution_x = int(width)
    render.resolution_y = int(height)
    render.resolution_percentage = 100
    render.fps = int(fps)
    render.fps_base = 1.0
    render.use_file_extension = True
    render.use_multiview = False
    render.use_sequencer = False
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGB"
    render.image_settings.color_depth = "8"
    render.filepath = str(output / "authored-")
    scene.frame_end = min(scene.frame_end, scene.frame_start + int(count) - 1)
    scene.frame_step = 1
    bpy.ops.render.render(animation=True)

    for index, frame in enumerate(range(scene.frame_start, scene.frame_end + 1)):
        Path(render.frame_path(frame=frame)).rename(output / f"frame-{index:06d}.png")


if __name__ == "__main__":
    main()
