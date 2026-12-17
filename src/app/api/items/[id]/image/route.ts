import { NextResponse } from 'next/server';
import { isSupabaseConfigured, supabaseAdmin as supabase } from '@/lib/supabase';
import { readDb } from '@/lib/db';
import { requirePermission } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, 'inventory:item:read');
    if (authCheck.errorResponse) {
      return authCheck.errorResponse;
    }

    const { id } = await params;
    const cleanId = (id || '').trim();
    if (!cleanId) {
      return new NextResponse('Item ID required', { status: 400 });
    }

    let rawImageUrl = '';

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('items')
        .select('image_url')
        .eq('id', cleanId)
        .maybeSingle();

      if (error || !data || !data.image_url) {
        return new NextResponse('Not Found', { status: 404 });
      }
      rawImageUrl = String(data.image_url);
    } else {
      const db = readDb();
      const item = db.items.find(i => i.id === cleanId);
      if (!item || !item.imageUrl) {
        return new NextResponse('Not Found', { status: 404 });
      }
      rawImageUrl = item.imageUrl;
    }

    // If stored as an external HTTP(S) URL, redirect directly
    if (/^https?:\/\//i.test(rawImageUrl)) {
      return NextResponse.redirect(rawImageUrl, {
        headers: { 'Cache-Control': 'private, max-age=86400' }
      });
    }

    // Decode data:image/<type>;base64,<payload> into binary image response
    const match = rawImageUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      return new NextResponse('Unsupported image format', { status: 415 });
    }

    const contentType = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    const hasVersion = new URL(request.url).searchParams.has('v');

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buffer.byteLength),
        'Cache-Control': hasVersion
          ? 'private, max-age=31536000, immutable'
          : 'private, max-age=86400'
      }
    });
  } catch (error) {
    console.error('Error serving item image:', error);
    return new NextResponse('Failed to load image', { status: 500 });
  }
}
