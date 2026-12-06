from PIL import Image, ImageDraw
import os

# Define SVG paths for our icons
svg_paths = {
    'icon16': 'icon16.svg',
    'icon48': 'icon48.svg', 
    'icon128': 'icon128.svg'
}

target_sizes = {
    'icon16': (32, 32),
    'icon48': (96, 96),
    'icon128': (256, 256)
}

output_dir = '.'

for name, svg_path in svg_paths.items():
    size = target_sizes[name]
    
    try:
        # Read SVG and convert to PNG
        img = Image.open(svg_path)
        img_resized = img.resize(size, Image.Resampling.LANCZOS)
        
        output_name = f'{name}.png'
        img_resized.save(output_dir / output_name, 'PNG')
        print(f'Successfully created {output_name}')
    except Exception as e:
        print(f"Error converting {svg_path}: {e}")

print("All conversions complete!")
