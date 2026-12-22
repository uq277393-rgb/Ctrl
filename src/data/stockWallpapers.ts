export type WallpaperCategory =
  | 'All'
  | 'Cyber & Tech'
  | 'Nature & Night'
  | 'Space & Cosmos'
  | 'Minimal & Dark';

export interface StockWallpaperItem {
  id: string;
  name: string;
  category: Exclude<WallpaperCategory, 'All'>;
  type: 'image' | 'gradient';
  src: string;
  previewCss?: string;
}

export interface UserWallpaperConfig {
  mode: 'default' | 'stock' | 'gallery';
  wallpaperId?: string;
  imageUrl?: string;
  dimOpacity: number; // 20 - 85
  blurEnabled: boolean;
}

export interface UserProfilePreferences {
  displayName: string;
  avatarUrl: string | null;
  wallpaper: UserWallpaperConfig;
}

export const DEFAULT_WALLPAPER_CONFIG: UserWallpaperConfig = {
  mode: 'default',
  wallpaperId: 'ctrl-obsidian',
  dimOpacity: 58,
  blurEnabled: false,
};

export const WALLPAPER_CATEGORIES: WallpaperCategory[] = [
  'All',
  'Cyber & Tech',
  'Nature & Night',
  'Space & Cosmos',
  'Minimal & Dark',
];

export const STOCK_WALLPAPERS: StockWallpaperItem[] = [
  // Cyber & Tech
  {
    id: 'cyber-grid',
    name: 'Neural Hex Grid',
    category: 'Cyber & Tech',
    type: 'image',
    src: '/src/assets/images/wp_cyber_grid_1797959547997.jpg',
  },
  {
    id: 'cyber-circuit',
    name: 'Obsidian Circuit',
    category: 'Cyber & Tech',
    type: 'image',
    src: '/src/assets/images/wp_cyber_circuit_1797959548395.jpg',
  },
  {
    id: 'cyber-aurora',
    name: 'Neon Light Wave',
    category: 'Cyber & Tech',
    type: 'image',
    src: '/src/assets/images/wp_cyber_aurora_1797959549130.jpg',
  },
  // Nature & Night
  {
    id: 'nature-aurora',
    name: 'Arctic Aurora',
    category: 'Nature & Night',
    type: 'image',
    src: '/src/assets/images/wp_nature_aurora_1797959549899.jpg',
  },
  {
    id: 'nature-ocean',
    name: 'Midnight Ocean',
    category: 'Nature & Night',
    type: 'image',
    src: '/src/assets/images/wp_nature_ocean_1797959574058.jpg',
  },
  {
    id: 'nature-forest',
    name: 'Twilight Pines',
    category: 'Nature & Night',
    type: 'image',
    src: '/src/assets/images/wp_nature_forest_1797959575273.jpg',
  },
  // Space & Cosmos
  {
    id: 'space-nebula',
    name: 'Indigo Nebula',
    category: 'Space & Cosmos',
    type: 'image',
    src: '/src/assets/images/wp_space_nebula_1797959576830.jpg',
  },
  {
    id: 'space-eclipse',
    name: 'Cyan Eclipse',
    category: 'Space & Cosmos',
    type: 'image',
    src: '/src/assets/images/wp_space_eclipse_1797959577187.jpg',
  },
  {
    id: 'space-galaxy',
    name: 'Silver Spiral',
    category: 'Space & Cosmos',
    type: 'image',
    src: '/src/assets/images/wp_space_galaxy_1797959598802.jpg',
  },
  // Minimal & Dark
  {
    id: 'minimal-fluid',
    name: 'Liquid Obsidian',
    category: 'Minimal & Dark',
    type: 'image',
    src: '/src/assets/images/wp_minimal_fluid_1797959600863.jpg',
  },
  {
    id: 'minimal-dusk',
    name: 'Indigo Dusk',
    category: 'Minimal & Dark',
    type: 'image',
    src: '/src/assets/images/wp_minimal_dusk_1797959601730.jpg',
  },
  {
    id: 'minimal-facets',
    name: 'Carbon Facets',
    category: 'Minimal & Dark',
    type: 'image',
    src: '/src/assets/images/wp_minimal_facets_1797959639272.jpg',
  },
  {
    id: 'minimal-studio',
    name: 'Executive Studio',
    category: 'Minimal & Dark',
    type: 'image',
    src: '/src/assets/images/wp_minimal_geo_1797959602153.jpg',
  },
  {
    id: 'ctrl-obsidian',
    name: 'CTRL Obsidian Mesh',
    category: 'Minimal & Dark',
    type: 'gradient',
    src: '',
    previewCss:
      'radial-gradient(circle at 20% 15%, rgba(0,229,255,0.18), transparent 45%), radial-gradient(circle at 82% 40%, rgba(123,97,255,0.22), transparent 50%), linear-gradient(160deg, #050B14 0%, #091326 100%)',
  },
  {
    id: 'emerald-pulse',
    name: 'Emerald Midnight',
    category: 'Cyber & Tech',
    type: 'gradient',
    src: '',
    previewCss:
      'radial-gradient(circle at 18% 20%, rgba(16,185,129,0.24), transparent 46%), radial-gradient(circle at 85% 75%, rgba(0,229,255,0.16), transparent 48%), linear-gradient(145deg, #040B10 0%, #061A1D 100%)',
  },
];

export function resolveWallpaperVisual(config: UserWallpaperConfig): {
  imageUrl: string | null;
  gradientCss: string | null;
} {
  if (config.mode === 'gallery' && config.imageUrl) {
    if (
      config.imageUrl.startsWith('data:image/') ||
      config.imageUrl.startsWith('/') ||
      /^https?:\/\//i.test(config.imageUrl)
    ) {
      return { imageUrl: config.imageUrl, gradientCss: null };
    }
  }
  if (config.mode === 'stock' && config.wallpaperId) {
    const match = STOCK_WALLPAPERS.find((w) => w.id === config.wallpaperId);
    if (match) {
      if (match.type === 'image') {
        return { imageUrl: match.src, gradientCss: null };
      }
      return { imageUrl: null, gradientCss: match.previewCss || null };
    }
  }
  return { imageUrl: null, gradientCss: null };
}

export async function compressImageFileToDataUrl(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = 0.82
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image is too large. Please pick an image smaller than 12 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          reject(new Error('Could not process selected image.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
