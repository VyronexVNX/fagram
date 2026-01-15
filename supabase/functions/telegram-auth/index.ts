import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createHmac, createHash } from "node:crypto";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const TELEGRAM_BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

interface TelegramAuthData {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
}

function verifyTelegramAuth(authData: TelegramAuthData, botToken: string): boolean {
  const { hash, ...data } = authData;
  
  // Create data-check-string
  const dataCheckArr = Object.entries(data)
    .filter(([_, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${value}`)
    .sort();
  const dataCheckString = dataCheckArr.join('\n');
  
  // Create secret key (SHA256 hash of bot token)
  const secretKey = createHash('sha256').update(botToken).digest();
  
  // Create HMAC-SHA256 of data-check-string
  const hmac = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  
  // Verify hash matches
  if (hmac !== hash) {
    console.log('Hash mismatch:', { expected: hmac, received: hash });
    return false;
  }
  
  // Check auth_date is not too old (allow 1 day)
  const now = Math.floor(Date.now() / 1000);
  if (now - authData.auth_date > 86400) {
    console.log('Auth data too old');
    return false;
  }
  
  return true;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authData: TelegramAuthData = await req.json();
    
    console.log('Telegram auth request for user:', authData.id);

    if (!TELEGRAM_BOT_TOKEN) {
      throw new Error('TELEGRAM_BOT_TOKEN not configured');
    }

    // Verify Telegram authentication
    const isValid = verifyTelegramAuth(authData, TELEGRAM_BOT_TOKEN);
    
    if (!isValid) {
      return new Response(JSON.stringify({
        success: false,
        error: 'Invalid Telegram authentication'
      }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Create Supabase admin client
    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    // Generate email from Telegram ID (users don't have real emails in Telegram login)
    const telegramEmail = `telegram_${authData.id}@fagram.app`;
    const displayName = [authData.first_name, authData.last_name].filter(Boolean).join(' ');
    const username = authData.username || `user${authData.id}`;

    // Check if user exists
    const { data: existingUsers } = await supabase.auth.admin.listUsers();
    const existingUser = existingUsers?.users?.find(u => u.email === telegramEmail);

    let userId: string;
    let session: any;

    if (existingUser) {
      // User exists, create a session
      userId = existingUser.id;
      
      // Generate a magic link token for the user
      const { data: signInData, error: signInError } = await supabase.auth.admin.generateLink({
        type: 'magiclink',
        email: telegramEmail,
      });

      if (signInError) {
        console.error('Sign in error:', signInError);
        throw signInError;
      }

      // Use the token to sign in
      const { data: sessionData, error: sessionError } = await supabase.auth.verifyOtp({
        token_hash: signInData.properties?.hashed_token || '',
        type: 'magiclink',
      });

      if (sessionError) {
        // Fallback: create a new session directly
        const { data: userData, error: userError } = await supabase.auth.admin.getUserById(userId);
        if (userError) throw userError;
        
        session = { user: userData.user };
      } else {
        session = sessionData.session;
      }

      // Update profile with latest Telegram data
      await supabase
        .from('profiles')
        .update({
          display_name: displayName,
          avatar_url: authData.photo_url || null,
          username: username,
        })
        .eq('user_id', userId);

    } else {
      // Create new user
      const tempPassword = crypto.randomUUID();
      
      const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
        email: telegramEmail,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          telegram_id: authData.id,
          username: username,
          display_name: displayName,
          avatar_url: authData.photo_url,
        },
      });

      if (createError) {
        console.error('Create user error:', createError);
        throw createError;
      }

      userId = newUser.user.id;

      // Update the auto-created profile with Telegram data
      await supabase
        .from('profiles')
        .update({
          display_name: displayName,
          avatar_url: authData.photo_url || null,
          username: username,
        })
        .eq('user_id', userId);

      // Sign in the new user
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: telegramEmail,
        password: tempPassword,
      });

      if (signInError) throw signInError;
      session = signInData.session;
    }

    console.log('Telegram auth successful for user:', userId);

    return new Response(JSON.stringify({
      success: true,
      user: {
        id: userId,
        telegram_id: authData.id,
        username: username,
        display_name: displayName,
        avatar_url: authData.photo_url,
      },
      session: session,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error in telegram-auth function:', errorMessage);
    return new Response(JSON.stringify({ 
      success: false,
      error: errorMessage 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
