import { NextResponse } from 'next/server';

export const PUBLIC_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-store',
};

export function publicJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: PUBLIC_CORS_HEADERS });
}

export function publicOptions() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
}
