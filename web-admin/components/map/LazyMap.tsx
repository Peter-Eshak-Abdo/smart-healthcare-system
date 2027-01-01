'use client';

import dynamic from 'next/dynamic';
import { HoloLoader } from '@/components/skeletons/HoloSkeleton';

/** The map library is downloaded only by someone who opens an address. */
export const LazyMap = dynamic(() => import('./MapPicker').then((m) => m.MapPicker), { ssr: false, loading: () => <HoloLoader shape="chart" /> });
