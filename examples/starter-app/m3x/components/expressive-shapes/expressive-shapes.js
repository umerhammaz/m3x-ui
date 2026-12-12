import {
  createScope,
  deleteInstance,
  getInstance,
  prefersReducedMotion,
  registerComponent,
  setInstance,
  uid,
} from '../../core/m3x.js';

const COMPONENT_NAME = 'expressive-shapes';
const SVG_NS = 'http://www.w3.org/2000/svg';
const UNSAFE_URI_RE = /^(?:javascript:|vbscript:|data:text\/html\b)/i;

/**
 * Complete dictionary of 26 Material 3 Expressive organic SVG shapes
 * normalized to a `0 0 100 100` coordinate viewBox.
 */
export const M3_SHAPES = Object.freeze({
  circle: Object.freeze({
    name: 'circle',
    label: 'Circle',
    viewBox: '0 0 100 100',
    path: 'M 50 4 A 46 46 0 1 1 49.99 4 Z',
  }),
  square: Object.freeze({
    name: 'square',
    label: 'Square',
    viewBox: '0 0 100 100',
    path: 'M 6 28 Q 6 6 28 6 L 72 6 Q 94 6 94 28 L 94 72 Q 94 94 72 94 L 28 94 Q 6 94 6 72 Z',
  }),
  slanted: Object.freeze({
    name: 'slanted',
    label: 'Slanted',
    viewBox: '0 0 100 100',
    path: 'M 17.24 25.76 Q 20 10 36 10 L 78 10 Q 94 10 91.24 25.76 L 82.76 74.24 Q 80 90 64 90 L 22 90 Q 6 90 8.76 74.24 Z',
  }),
  arch: Object.freeze({
    name: 'arch',
    label: 'Arch',
    viewBox: '0 0 100 100',
    path: 'M 10 50 A 40 40 0 0 1 90 50 L 90 78 Q 90 92 76 92 L 24 92 Q 10 92 10 78 Z',
  }),
  semicircle: Object.freeze({
    name: 'semicircle',
    label: 'Semicircle',
    viewBox: '0 0 100 100',
    path: 'M 6 66 A 44 44 0 0 1 94 66 Q 94 78 82 78 L 18 78 Q 6 78 6 66 Z',
  }),
  oval: Object.freeze({
    name: 'oval',
    label: 'Oval',
    viewBox: '0 0 100 100',
    path: 'M 50 14 C 78 14, 96 30, 96 50 C 96 70, 78 86, 50 86 C 22 86, 4 70, 4 50 C 4 30, 22 14, 50 14 Z',
  }),
  pill: Object.freeze({
    name: 'pill',
    label: 'Pill',
    viewBox: '0 0 100 100',
    path: 'M 28 24 L 72 24 A 26 26 0 0 1 72 76 L 28 76 A 26 26 0 0 1 28 24 Z',
  }),
  triangle: Object.freeze({
    name: 'triangle',
    label: 'Triangle',
    viewBox: '0 0 100 100',
    path: 'M 43 26.12 Q 50 14 57 26.12 L 83.7 72.38 Q 90.7 84.5 76.7 84.5 L 23.3 84.5 Q 9.3 84.5 16.3 72.38 Z',
  }),
  diamond: Object.freeze({
    name: 'diamond',
    label: 'Diamond',
    viewBox: '0 0 100 100',
    path: 'M 40.1 13.9 Q 50 4 59.9 13.9 L 86.1 40.1 Q 96 50 86.1 59.9 L 59.9 86.1 Q 50 96 40.1 86.1 L 13.9 59.9 Q 4 50 13.9 40.1 Z',
  }),
  pentagon: Object.freeze({
    name: 'pentagon',
    label: 'Pentagon',
    viewBox: '0 0 100 100',
    path: 'M 39.48 14.64 Q 50 7 60.52 14.64 L 83.23 31.14 Q 93.75 38.79 89.73 51.15 L 81.06 77.85 Q 77.04 90.21 64.04 90.21 L 35.96 90.21 Q 22.96 90.21 18.94 77.85 L 10.27 51.15 Q 6.25 38.79 16.77 31.14 Z',
  }),
  gem: Object.freeze({
    name: 'gem',
    label: 'Gem',
    viewBox: '0 0 100 100',
    path: 'M 23.13 18.59 Q 30 10 41 10 L 59 10 Q 70 10 76.87 18.59 L 87.13 31.41 Q 94 40 86.89 48.4 L 57.11 83.6 Q 50 92 42.89 83.6 L 13.11 48.4 Q 6 40 12.87 31.41 Z',
  }),
  sunny: Object.freeze({
    name: 'sunny',
    label: 'Sunny',
    viewBox: '0 0 100 100',
    path: 'M 50 3 C 54.78 3, 58.02 14.35, 63.78 16.74 C 69.54 19.13, 79.86 13.39, 83.23 16.77 C 86.61 20.14, 80.87 30.46, 83.26 36.22 C 85.65 41.98, 97 45.22, 97 50 C 97 54.78, 85.65 58.02, 83.26 63.78 C 80.87 69.54, 86.61 79.86, 83.23 83.23 C 79.86 86.61, 69.54 80.87, 63.78 83.26 C 58.02 85.65, 54.78 97, 50 97 C 45.22 97, 41.98 85.65, 36.22 83.26 C 30.46 80.87, 20.14 86.61, 16.77 83.23 C 13.39 79.86, 19.13 69.54, 16.74 63.78 C 14.35 58.02, 3 54.78, 3 50 C 3 45.22, 14.35 41.98, 16.74 36.22 C 19.13 30.46, 13.39 20.14, 16.77 16.77 C 20.14 13.39, 30.46 19.13, 36.22 16.74 C 41.98 14.35, 45.22 3, 50 3 Z',
  }),
  'very-sunny': Object.freeze({
    name: 'very-sunny',
    label: 'Very Sunny',
    viewBox: '0 0 100 100',
    path: 'M 50 3 C 52.85 3, 54.7 13.12, 58.23 13.93 C 61.77 14.73, 67.82 6.42, 70.39 7.65 C 72.96 8.89, 70.23 18.81, 73.07 21.07 C 75.9 23.33, 84.97 18.46, 86.75 20.7 C 88.53 22.93, 81.76 30.68, 83.34 33.95 C 84.91 37.21, 95.19 36.76, 95.82 39.54 C 96.46 42.32, 87 46.37, 87 50 C 87 53.63, 96.46 57.68, 95.82 60.46 C 95.19 63.24, 84.91 62.79, 83.34 66.05 C 81.76 69.32, 88.53 77.07, 86.75 79.3 C 84.97 81.54, 75.9 76.67, 73.07 78.93 C 70.23 81.19, 72.96 91.11, 70.39 92.35 C 67.82 93.58, 61.77 85.27, 58.23 86.07 C 54.7 86.88, 52.85 97, 50 97 C 47.15 97, 45.3 86.88, 41.77 86.07 C 38.23 85.27, 32.18 93.58, 29.61 92.35 C 27.04 91.11, 29.77 81.19, 26.93 78.93 C 24.1 76.67, 15.03 81.54, 13.25 79.3 C 11.47 77.07, 18.24 69.32, 16.66 66.05 C 15.09 62.79, 4.81 63.24, 4.18 60.46 C 3.54 57.68, 13 53.63, 13 50 C 13 46.37, 3.54 42.32, 4.18 39.54 C 4.81 36.76, 15.09 37.21, 16.66 33.95 C 18.24 30.68, 11.47 22.93, 13.25 20.7 C 15.03 18.46, 24.1 23.33, 26.93 21.07 C 29.77 18.81, 27.04 8.89, 29.61 7.65 C 32.18 6.42, 38.23 14.73, 41.77 13.93 C 45.3 13.12, 47.15 3, 50 3 Z',
  }),
  'cookie-4': Object.freeze({
    name: 'cookie-4',
    label: 'Cookie 4',
    viewBox: '0 0 100 100',
    path: 'M 83.23 16.77 C 88.95 22.49, 83 38.48, 83 50 C 83 61.52, 88.95 77.51, 83.23 83.23 C 77.51 88.95, 61.52 83, 50 83 C 38.48 83, 22.49 88.95, 16.77 83.23 C 11.05 77.51, 17 61.52, 17 50 C 17 38.48, 11.05 22.49, 16.77 16.77 C 22.49 11.05, 38.48 17, 50 17 C 61.52 17, 77.51 11.05, 83.23 16.77 Z',
  }),
  'cookie-6': Object.freeze({
    name: 'cookie-6',
    label: 'Cookie 6',
    viewBox: '0 0 100 100',
    path: 'M 50 3 C 56.41 3, 61.44 13.88, 68.5 17.96 C 75.56 22.03, 87.5 20.95, 90.7 26.5 C 93.91 32.05, 87 41.85, 87 50 C 87 58.15, 93.91 67.95, 90.7 73.5 C 87.5 79.05, 75.56 77.97, 68.5 82.04 C 61.44 86.12, 56.41 97, 50 97 C 43.59 97, 38.56 86.12, 31.5 82.04 C 24.44 77.97, 12.5 79.05, 9.3 73.5 C 6.09 67.95, 13 58.15, 13 50 C 13 41.85, 6.09 32.05, 9.3 26.5 C 12.5 20.95, 24.44 22.03, 31.5 17.96 C 38.56 13.88, 43.59 3, 50 3 Z',
  }),
  'cookie-9': Object.freeze({
    name: 'cookie-9',
    label: 'Cookie 9',
    viewBox: '0 0 100 100',
    path: 'M 50 3 C 54.62 3, 58.1 11.45, 63.34 13.35 C 68.58 15.26, 76.67 11.02, 80.21 14 C 83.75 16.97, 80.99 25.67, 83.77 30.5 C 86.56 35.33, 95.48 37.28, 96.29 41.84 C 97.09 46.39, 89.38 51.28, 88.41 56.77 C 87.44 62.26, 93.02 69.5, 90.7 73.5 C 88.39 77.5, 79.34 76.29, 75.07 79.88 C 70.8 83.46, 70.42 92.58, 66.07 94.17 C 61.73 95.75, 55.57 89, 50 89 C 44.43 89, 38.27 95.75, 33.93 94.17 C 29.58 92.58, 29.2 83.46, 24.93 79.88 C 20.66 76.29, 11.61 77.5, 9.3 73.5 C 6.98 69.5, 12.56 62.26, 11.59 56.77 C 10.62 51.28, 2.91 46.39, 3.71 41.84 C 4.52 37.28, 13.44 35.33, 16.23 30.5 C 19.01 25.67, 16.25 16.97, 19.79 14 C 23.33 11.02, 31.42 15.26, 36.66 13.35 C 41.9 11.45, 45.38 3, 50 3 Z',
  }),
  'cookie-12': Object.freeze({
    name: 'cookie-12',
    label: 'Cookie 12',
    viewBox: '0 0 100 100',
    path: 'M 50 3 C 53.59 3, 56.28 10.27, 60.35 11.36 C 64.43 12.45, 70.39 7.5, 73.5 9.3 C 76.61 11.09, 75.3 18.73, 78.28 21.72 C 81.27 24.7, 88.91 23.39, 90.7 26.5 C 92.5 29.61, 87.55 35.57, 88.64 39.65 C 89.73 43.72, 97 46.41, 97 50 C 97 53.59, 89.73 56.28, 88.64 60.35 C 87.55 64.43, 92.5 70.39, 90.7 73.5 C 88.91 76.61, 81.27 75.3, 78.28 78.28 C 75.3 81.27, 76.61 88.91, 73.5 90.7 C 70.39 92.5, 64.43 87.55, 60.35 88.64 C 56.28 89.73, 53.59 97, 50 97 C 46.41 97, 43.72 89.73, 39.65 88.64 C 35.57 87.55, 29.61 92.5, 26.5 90.7 C 23.39 88.91, 24.7 81.27, 21.72 78.28 C 18.73 75.3, 11.09 76.61, 9.3 73.5 C 7.5 70.39, 12.45 64.43, 11.36 60.35 C 10.27 56.28, 3 53.59, 3 50 C 3 46.41, 10.27 43.72, 11.36 39.65 C 12.45 35.57, 7.5 29.61, 9.3 26.5 C 11.09 23.39, 18.73 24.7, 21.72 21.72 C 24.7 18.73, 23.39 11.09, 26.5 9.3 C 29.61 7.5, 35.57 12.45, 39.65 11.36 C 43.72 10.27, 46.41 3, 50 3 Z',
  }),
  ghostish: Object.freeze({
    name: 'ghostish',
    label: 'Ghostish',
    viewBox: '0 0 100 100',
    path: 'M 50 6 C 60.24 6, 75.28 9.6, 82 16 C 88.72 22.4, 91.04 35.44, 92 46 C 92.96 56.56, 91.2 74.64, 88 82 C 84.8 89.36, 78.08 91.68, 72 92 C 65.92 92.32, 57.04 84, 50 84 C 42.96 84, 34.08 92.32, 28 92 C 21.92 91.68, 15.2 89.36, 12 82 C 8.8 74.64, 7.04 56.56, 8 46 C 8.96 35.44, 11.28 22.4, 18 16 C 24.72 9.6, 39.76 6, 50 6 Z',
  }),
  'clover-4': Object.freeze({
    name: 'clover-4',
    label: 'Clover 4',
    viewBox: '0 0 100 100',
    path: 'M 60.99 7.21 C 65.97 5.97, 78.46 12, 83.23 16.77 C 88 21.54, 94.03 34.03, 92.79 39.01 C 91.56 44, 75 46.7, 75 50 C 75 53.3, 91.56 56, 92.79 60.99 C 94.03 65.97, 88 78.46, 83.23 83.23 C 78.46 88, 65.97 94.03, 60.99 92.79 C 56 91.56, 53.3 75, 50 75 C 46.7 75, 44 91.56, 39.01 92.79 C 34.03 94.03, 21.54 88, 16.77 83.23 C 12 78.46, 5.97 65.97, 7.21 60.99 C 8.44 56, 25 53.3, 25 50 C 25 46.7, 8.44 44, 7.21 39.01 C 5.97 34.03, 12 21.54, 16.77 16.77 C 21.54 12, 34.03 5.97, 39.01 7.21 C 44 8.44, 46.7 25, 50 25 C 53.3 25, 56 8.44, 60.99 7.21 Z',
  }),
  'clover-8': Object.freeze({
    name: 'clover-8',
    label: 'Clover 8',
    viewBox: '0 0 100 100',
    path: 'M 38.34 7.39 C 40.06 4.49, 46.5 3, 50 3 C 53.5 3, 59.94 4.49, 61.66 7.39 C 63.38 10.28, 59.95 21.65, 61.48 22.28 C 63.02 22.92, 68.63 12.45, 71.89 11.62 C 75.15 10.8, 80.76 14.29, 83.23 16.77 C 85.71 19.24, 89.2 24.85, 88.38 28.11 C 87.55 31.37, 77.08 36.98, 77.72 38.52 C 78.35 40.05, 89.72 36.62, 92.61 38.34 C 95.51 40.06, 97 46.5, 97 50 C 97 53.5, 95.51 59.94, 92.61 61.66 C 89.72 63.38, 78.35 59.95, 77.72 61.48 C 77.08 63.02, 87.55 68.63, 88.38 71.89 C 89.2 75.15, 85.71 80.76, 83.23 83.23 C 80.76 85.71, 75.15 89.2, 71.89 88.38 C 68.63 87.55, 63.02 77.08, 61.48 77.72 C 59.95 78.35, 63.38 89.72, 61.66 92.61 C 59.94 95.51, 53.5 97, 50 97 C 46.5 97, 40.06 95.51, 38.34 92.61 C 36.62 89.72, 40.05 78.35, 38.52 77.72 C 36.98 77.08, 31.37 87.55, 28.11 88.38 C 24.85 89.2, 19.24 85.71, 16.77 83.23 C 14.29 80.76, 10.8 75.15, 11.62 71.89 C 12.45 68.63, 22.92 63.02, 22.28 61.48 C 21.65 59.95, 10.28 63.38, 7.39 61.66 C 4.49 59.94, 3 53.5, 3 50 C 3 46.5, 4.49 40.06, 7.39 38.34 C 10.28 36.62, 21.65 40.05, 22.28 38.52 C 22.92 36.98, 12.45 31.37, 11.62 28.11 C 10.8 24.85, 14.29 19.24, 16.77 16.77 C 19.24 14.29, 24.85 10.8, 28.11 11.62 C 31.37 12.45, 36.98 22.92, 38.52 22.28 C 40.05 21.65, 36.62 10.28, 38.34 7.39 Z',
  }),
  burst: Object.freeze({
    name: 'burst',
    label: 'Burst',
    viewBox: '0 0 100 100',
    path: 'M 48.79 4.96 Q 50 2 51.21 4.96 L 56.56 18.06 Q 57.76 21.02 60.29 19.06 L 71.47 10.39 Q 74 8.43 73.57 11.6 L 71.65 25.62 Q 71.21 28.79 74.38 28.35 L 88.4 26.43 Q 91.57 26 89.61 28.53 L 80.94 39.71 Q 78.98 42.24 81.94 43.44 L 95.04 48.79 Q 98 50 95.04 51.21 L 81.94 56.56 Q 78.98 57.76 80.94 60.29 L 89.61 71.47 Q 91.57 74 88.4 73.57 L 74.38 71.65 Q 71.21 71.21 71.65 74.38 L 73.57 88.4 Q 74 91.57 71.47 89.61 L 60.29 80.94 Q 57.76 78.98 56.56 81.94 L 51.21 95.04 Q 50 98 48.79 95.04 L 43.44 81.94 Q 42.24 78.98 39.71 80.94 L 28.53 89.61 Q 26 91.57 26.43 88.4 L 28.35 74.38 Q 28.79 71.21 25.62 71.65 L 11.6 73.57 Q 8.43 74 10.39 71.47 L 19.06 60.29 Q 21.02 57.76 18.06 56.56 L 4.96 51.21 Q 2 50 4.96 48.79 L 18.06 43.44 Q 21.02 42.24 19.06 39.71 L 10.39 28.53 Q 8.43 26 11.6 26.43 L 25.62 28.35 Q 28.79 28.79 28.35 25.62 L 26.43 11.6 Q 26 8.43 28.53 10.39 L 39.71 19.06 Q 42.24 21.02 43.44 18.06 Z',
  }),
  'soft-burst': Object.freeze({
    name: 'soft-burst',
    label: 'Soft Burst',
    viewBox: '0 0 100 100',
    path: 'M 50 3 C 53.54 3, 55.41 17.06, 60.2 18.62 C 64.99 20.17, 74.77 9.9, 77.63 11.98 C 80.49 14.05, 73.74 26.53, 76.7 30.6 C 79.66 34.68, 93.61 32.11, 94.7 35.48 C 95.79 38.84, 83 44.97, 83 50 C 83 55.03, 95.79 61.16, 94.7 64.52 C 93.61 67.89, 79.66 65.32, 76.7 69.4 C 73.74 73.47, 80.49 85.95, 77.63 88.02 C 74.77 90.1, 64.99 79.83, 60.2 81.38 C 55.41 82.94, 53.54 97, 50 97 C 46.46 97, 44.59 82.94, 39.8 81.38 C 35.01 79.83, 25.23 90.1, 22.37 88.02 C 19.51 85.95, 26.26 73.47, 23.3 69.4 C 20.34 65.32, 6.39 67.89, 5.3 64.52 C 4.21 61.16, 17 55.03, 17 50 C 17 44.97, 4.21 38.84, 5.3 35.48 C 6.39 32.11, 20.34 34.68, 23.3 30.6 C 26.26 26.53, 19.51 14.05, 22.37 11.98 C 25.23 9.9, 35.01 20.17, 39.8 18.62 C 44.59 17.06, 46.46 3, 50 3 Z',
  }),
  flower: Object.freeze({
    name: 'flower',
    label: 'Flower',
    viewBox: '0 0 100 100',
    path: 'M 55.54 6.17 C 58.24 4.61, 64.75 5.24, 67.99 6.58 C 71.22 7.92, 76.28 12.08, 77.08 15.09 C 77.88 18.1, 72.16 25.49, 73.33 26.67 C 74.51 27.84, 81.9 22.12, 84.91 22.92 C 87.92 23.72, 92.08 28.78, 93.42 32.01 C 94.76 35.25, 95.39 41.76, 93.83 44.46 C 92.27 47.16, 83 48.34, 83 50 C 83 51.66, 92.27 52.84, 93.83 55.54 C 95.39 58.24, 94.76 64.75, 93.42 67.99 C 92.08 71.22, 87.92 76.28, 84.91 77.08 C 81.9 77.88, 74.51 72.16, 73.33 73.33 C 72.16 74.51, 77.88 81.9, 77.08 84.91 C 76.28 87.92, 71.22 92.08, 67.99 93.42 C 64.75 94.76, 58.24 95.39, 55.54 93.83 C 52.84 92.27, 51.66 83, 50 83 C 48.34 83, 47.16 92.27, 44.46 93.83 C 41.76 95.39, 35.25 94.76, 32.01 93.42 C 28.78 92.08, 23.72 87.92, 22.92 84.91 C 22.12 81.9, 27.84 74.51, 26.67 73.33 C 25.49 72.16, 18.1 77.88, 15.09 77.08 C 12.08 76.28, 7.92 71.22, 6.58 67.99 C 5.24 64.75, 4.61 58.24, 6.17 55.54 C 7.73 52.84, 17 51.66, 17 50 C 17 48.34, 7.73 47.16, 6.17 44.46 C 4.61 41.76, 5.24 35.25, 6.58 32.01 C 7.92 28.78, 12.08 23.72, 15.09 22.92 C 18.1 22.12, 25.49 27.84, 26.67 26.67 C 27.84 25.49, 22.12 18.1, 22.92 15.09 C 23.72 12.08, 28.78 7.92, 32.01 6.58 C 35.25 5.24, 41.76 4.61, 44.46 6.17 C 47.16 7.73, 48.34 17, 50 17 C 51.66 17, 52.84 7.73, 55.54 6.17 Z',
  }),
  heart: Object.freeze({
    name: 'heart',
    label: 'Heart',
    viewBox: '0 0 100 100',
    path: 'M 50 88 C 47 85, 8 60, 8 32 C 8 16, 21 8, 34 8 C 43 8, 48 13, 50 19 C 52 13, 57 8, 66 8 C 79 8, 92 16, 92 32 C 92 60, 53 85, 50 88 Z',
  }),
  hexagon: Object.freeze({
    name: 'hexagon',
    label: 'Hexagon',
    viewBox: '0 0 100 100',
    path: 'M 39.61 10 Q 50 4 60.39 10 L 79.44 21 Q 89.84 27 89.84 39 L 89.84 61 Q 89.84 73 79.44 79 L 60.39 90 Q 50 96 39.61 90 L 20.56 79 Q 10.16 73 10.16 61 L 10.16 39 Q 10.16 27 20.56 21 Z',
  }),
  fan: Object.freeze({
    name: 'fan',
    label: 'Fan',
    viewBox: '0 0 100 100',
    path: 'M 10 22 Q 10 10 22 10 L 42 10 A 48 48 0 0 1 90 58 L 90 78 Q 90 90 78 90 L 22 90 Q 10 90 10 78 Z',
  }),
});

export const M3_SHAPE_NAMES = Object.freeze(Object.keys(M3_SHAPES));

/**
 * Safely constructs an SVG element for any shape in `M3_SHAPES` using `createElementNS`.
 * Never uses `innerHTML`.
 *
 * @param {string} shapeName
 * @param {{
 *   size?: number | string,
 *   className?: string,
 *   label?: string,
 *   src?: string,
 *   fill?: string,
 *   stroke?: string,
 *   strokeWidth?: number,
 *   doc?: Document,
 * }} [options]
 * @returns {SVGSVGElement}
 */
export function createShapeSvg(shapeName, options = {}) {
  const doc = options.doc || (typeof document !== 'undefined' ? document : null);
  if (!doc) {
    throw new Error('[m3x/expressive-shapes] createShapeSvg requires a browser document.');
  }

  const def = M3_SHAPES[shapeName] || M3_SHAPES.circle;
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', def.viewBox);
  svg.setAttribute('class', options.className ? `m3-shape__svg ${options.className}` : 'm3-shape__svg');

  if (options.size != null) {
    const dim = typeof options.size === 'number' ? `${options.size}px` : String(options.size);
    svg.setAttribute('width', dim);
    svg.setAttribute('height', dim);
  }

  if (options.label) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', String(options.label));
    const title = doc.createElementNS(SVG_NS, 'title');
    title.textContent = String(options.label);
    svg.appendChild(title);
  } else {
    svg.setAttribute('aria-hidden', 'true');
  }

  const trimmedSrc = typeof options.src === 'string' ? options.src.trim() : '';
  const safeSrc =
    trimmedSrc !== '' && !UNSAFE_URI_RE.test(trimmedSrc.replace(/[\u0000-\u0020]+/g, ''))
      ? trimmedSrc
      : null;

  if (safeSrc) {
    const clipId = uid('m3-shape-clip');
    const defs = doc.createElementNS(SVG_NS, 'defs');
    const clipPath = doc.createElementNS(SVG_NS, 'clipPath');
    clipPath.setAttribute('id', clipId);

    const clipShape = doc.createElementNS(SVG_NS, 'path');
    clipShape.setAttribute('d', def.path);
    clipPath.appendChild(clipShape);
    defs.appendChild(clipPath);
    svg.appendChild(defs);

    const image = doc.createElementNS(SVG_NS, 'image');
    image.setAttribute('href', safeSrc);
    image.setAttribute('width', '100');
    image.setAttribute('height', '100');
    image.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    image.setAttribute('clip-path', `url(#${clipId})`);
    svg.appendChild(image);
  } else {
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', 'm3-shape__path');
    path.setAttribute('d', def.path);
    if (options.fill) path.style.fill = String(options.fill);
    if (options.stroke) path.style.stroke = String(options.stroke);
    if (options.strokeWidth != null) path.style.strokeWidth = String(options.strokeWidth);
    svg.appendChild(path);
  }

  return svg;
}

/**
 * Hydrates a `<div class="m3-shape" data-m3-shape="...">` container with safe SVG rendering
 * or `objectBoundingBox` image masking for nested `<img>` elements.
 *
 * @param {HTMLElement} element
 * @param {{ shape?: string }} [options]
 */
export function createExpressiveShapes(element, options = {}) {
  if (!element || element.nodeType !== 1) return null;

  const existing = getInstance(element, COMPONENT_NAME);
  if (existing) return existing;

  const doc = element.ownerDocument || document;
  const scope = createScope();
  let baseShape = options.shape || element.dataset.m3Shape || 'circle';
  let currentShape = baseShape;
  let renderedSvg = null;
  let clipSvg = null;
  let clippedImg = null;
  let swapAnim = null;

  function playSwapPulse(targetNode) {
    if (!targetNode || prefersReducedMotion() || typeof targetNode.animate !== 'function') return;
    try {
      swapAnim?.cancel?.();
      swapAnim = targetNode.animate(
        [
          { transform: 'scale(0.92)' },
          { transform: 'scale(1.03)' },
          { transform: 'scale(1)' },
        ],
        {
          duration: 240,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
        },
      );
    } catch {
      // Ignore WAAPI environments without SVG transform animation support.
    }
  }

  function renderShape(shapeName, { animateSwap = false } = {}) {
    const def = M3_SHAPES[shapeName] || M3_SHAPES.circle;
    const changed = def.name !== currentShape;
    currentShape = def.name;
    if (element.dataset.m3Shape !== def.name) {
      element.dataset.m3Shape = def.name;
    }

    const childImg = element.querySelector(':scope > img');
    if (childImg) {
      if (renderedSvg) {
        renderedSvg.remove();
        renderedSvg = null;
      }
      if (!clipSvg) {
        clipSvg = doc.createElementNS(SVG_NS, 'svg');
        clipSvg.setAttribute('class', 'm3-shape__clip-defs');
        clipSvg.setAttribute('width', '0');
        clipSvg.setAttribute('height', '0');
        clipSvg.setAttribute('aria-hidden', 'true');

        const defs = doc.createElementNS(SVG_NS, 'defs');
        const clipPath = doc.createElementNS(SVG_NS, 'clipPath');
        const clipId = uid('m3-shape-img-clip');
        clipPath.setAttribute('id', clipId);
        clipPath.setAttribute('clipPathUnits', 'objectBoundingBox');

        const clipPathNode = doc.createElementNS(SVG_NS, 'path');
        clipPathNode.setAttribute('transform', 'scale(0.01)');
        clipPathNode.setAttribute('d', def.path);

        clipPath.appendChild(clipPathNode);
        defs.appendChild(clipPath);
        clipSvg.appendChild(defs);
        element.appendChild(clipSvg);

        clippedImg = childImg;
        clippedImg.style.clipPath = `url(#${clipId})`;
      } else {
        const pathNode = clipSvg.querySelector('path');
        if (pathNode) pathNode.setAttribute('d', def.path);
        if (animateSwap && changed) playSwapPulse(clippedImg);
      }
      return;
    }

    if (renderedSvg) {
      const pathNode = element.dataset.m3Src
        ? renderedSvg.querySelector('clipPath path')
        : renderedSvg.querySelector('.m3-shape__path');
      if (pathNode) {
        pathNode.setAttribute('d', def.path);
        if (animateSwap && changed) playSwapPulse(renderedSvg);
        return;
      }
      renderedSvg.remove();
      renderedSvg = null;
    }

    renderedSvg = createShapeSvg(def.name, {
      doc,
      label: element.dataset.m3Label || element.getAttribute('aria-label') || '',
      src: element.dataset.m3Src || '',
    });
    element.appendChild(renderedSvg);
  }

  renderShape(currentShape);
  baseShape = currentShape;

  const hoverShape = element.dataset.m3ShapeHover;
  if (hoverShape && M3_SHAPES[hoverShape]) {
    let toggled = false;
    const enterHover = () => renderShape(hoverShape, { animateSwap: true });
    const leaveHover = () => renderShape(toggled ? hoverShape : baseShape, { animateSwap: true });
    scope.on(element, 'pointerenter', enterHover);
    scope.on(element, 'pointerleave', leaveHover);
    scope.on(element, 'focusin', enterHover);
    scope.on(element, 'focusout', leaveHover);
    if (element.tagName === 'BUTTON') {
      scope.on(element, 'click', () => {
        toggled = !toggled;
        element.setAttribute('aria-pressed', String(toggled));
        renderShape(toggled ? hoverShape : baseShape, { animateSwap: true });
      });
    }
  }

  scope.add(() => {
    try {
      swapAnim?.cancel?.();
    } catch {
      // Ignore canceled WAAPI animation.
    }
    swapAnim = null;
    renderedSvg?.remove();
    clipSvg?.remove();
    if (clippedImg) clippedImg.style.removeProperty('clip-path');
    renderedSvg = null;
    clipSvg = null;
    clippedImg = null;
  });

  const instance = {
    element,
    getShape: () => currentShape,
    setShape: (nextShape) => {
      renderShape(nextShape);
      baseShape = currentShape;
    },
    destroy() {
      scope.cleanup();
      deleteInstance(element, COMPONENT_NAME);
    },
  };

  return setInstance(element, COMPONENT_NAME, instance);
}

/**
 * Auto-renders all `[data-m3-shape]` containers within `root`.
 * @param {ParentNode} [root=document]
 */
export function initExpressiveShapes(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const targets = [];
  if (root.nodeType === 1 && root.matches?.('[data-m3-shape]')) {
    targets.push(root);
  }
  targets.push(...root.querySelectorAll('[data-m3-shape]'));
  return targets.map((node) => createExpressiveShapes(node)).filter(Boolean);
}

registerComponent(COMPONENT_NAME, initExpressiveShapes);
