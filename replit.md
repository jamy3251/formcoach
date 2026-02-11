# FormCoach - Replit Agent Guide

## Overview

FormCoach is a fitness form coaching mobile application built with Expo (React Native) and an Express backend. The app helps users track their workout form, providing real-time feedback during exercise sessions, calibration for body measurements, and detailed post-workout reports. The UI is in Korean, targeting Korean-speaking fitness enthusiasts.

Key features:
- **Onboarding flow**: Collects user goals, fitness level, and health concerns
- **Body calibration**: 1-minute 5-step calibration with simulated pose detection (skeleton overlay, countdown timers, progressive measurement display, joint detection visualization)
- **Exercise library**: Categorized exercises (upper body, lower body, full body) with detailed form guidance
- **Live workout sessions**: Real-time form scoring, rep counting, tempo tracking, and cue feedback
- **Post-session reports**: Detailed analysis with form scores, ROM percentages, symmetry scores, and muscle activation data
- **Video Analysis Lab (기록실)**: Record/upload workout videos for AI form analysis with exercise-specific error detection, muscle activation estimates, tempo analysis, and improvement suggestions
- **Workout Programs**: Structured training routines (3/4/5-day splits across beginner/intermediate/advanced levels) with day-by-day exercise breakdowns, sets/reps/rest info, equipment types, machine percentages, and active program tracking with weekly progress
- **Progress history**: Track sessions over time with trends and weekly stats

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend (Expo / React Native)

- **Framework**: Expo SDK 54 with expo-router v6 for file-based routing
- **Navigation**: Tab-based layout with 5 tabs (Home, Workouts, Analysis Lab, History, Profile) plus modal screens for onboarding, calibration, workout sessions, and reports
- **State Management**: React Context (`FitnessContext`) for all fitness data (profile, sessions, exercises, calibration, video analyses) with AsyncStorage for persistence
- **Server Communication**: TanStack React Query with a custom `apiRequest` helper that resolves the API URL from `EXPO_PUBLIC_DOMAIN` environment variable
- **Styling**: Dark theme throughout using a centralized color system (`constants/colors.ts`), no external CSS framework
- **Animations**: react-native-reanimated for transitions, feedback banners, and UI polish
- **Fonts**: Google Fonts (Outfit family) loaded via expo-font
- **Key Libraries**: expo-haptics for tactile feedback, expo-linear-gradient for gradients, react-native-svg for progress rings, expo-image-picker and expo-video for media

### Backend (Express)

- **Runtime**: Node.js with Express v5
- **Location**: `server/` directory with `index.ts` (entry), `routes.ts` (route registration), and `storage.ts` (data layer)
- **Storage**: Currently uses in-memory storage (`MemStorage` class) with a `Map` for users. The interface `IStorage` is designed to be swapped out for a database-backed implementation
- **CORS**: Dynamic CORS setup supporting Replit domains and localhost for development
- **Static Serving**: In production, serves Expo web build from `dist/` directory; in development, proxies to Metro bundler
- **Build**: Server is bundled with esbuild to `server_dist/` for production

### Database Schema (Drizzle + PostgreSQL)

- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema file**: `shared/schema.ts` — currently defines a `users` table with `id` (UUID), `username`, and `password`
- **Validation**: drizzle-zod generates Zod schemas from the Drizzle table definitions
- **Config**: `drizzle.config.ts` reads `DATABASE_URL` from environment
- **Migrations**: Output to `./migrations` directory
- **Push command**: `npm run db:push` to sync schema

The schema is minimal right now. Most fitness data (sessions, calibration, profiles) is stored client-side in AsyncStorage via FitnessContext. The database schema will likely need to be expanded to persist workout sessions, user profiles, calibration data, and exercise templates server-side.

### Shared Code

- `shared/schema.ts` is imported by both server and client (via `@shared/*` path alias)
- TypeScript path aliases: `@/*` maps to project root, `@shared/*` maps to `./shared/*`

### Development Workflow

- **Two processes needed in development**: 
  1. `npm run expo:dev` — Expo Metro bundler
  2. `npm run server:dev` — Express server (uses tsx for TypeScript)
- **Production build**: `npm run expo:static:build` builds Expo web, `npm run server:build` bundles the server, `npm run server:prod` runs production
- Server runs on port 5000 (configured in `server/index.ts`)
- The Express server proxies to Metro in development and serves static files in production

### File-Based Routing Structure

```
app/
  _layout.tsx          — Root layout with providers
  +not-found.tsx       — 404 screen
  +native-intent.tsx   — Deep link redirect
  onboarding.tsx       — Onboarding flow (full screen modal)
  calibration.tsx      — Body calibration flow
  (tabs)/
    _layout.tsx        — Tab navigator layout
    index.tsx          — Home tab
    workouts.tsx       — Exercise library tab
    analysis.tsx       — Video analysis lab (기록실)
    history.tsx        — Session history tab
    profile.tsx        — User profile tab
  workout/[id].tsx     — Exercise detail screen
  session/[id].tsx     — Active workout session
  report/[id].tsx      — Post-workout report
  analysis-detail/[id].tsx — Video analysis detail view
  program/[id].tsx     — Workout program detail view
```

## External Dependencies

- **PostgreSQL**: Database via `DATABASE_URL` environment variable, managed through Drizzle ORM
- **AsyncStorage**: Client-side persistence for fitness data (profiles, sessions, calibration)
- **Expo Services**: Standard Expo ecosystem (splash screen, fonts, haptics, image picker, video, location)
- **No external APIs currently integrated**: Form scoring and rep detection appear to be simulated/algorithmic on-device rather than using an external ML service
- **No authentication system implemented yet**: The users table exists in the schema but no auth routes or middleware are in place