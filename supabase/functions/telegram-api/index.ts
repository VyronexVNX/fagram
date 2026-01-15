import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const TELEGRAM_API_ID = Deno.env.get('TELEGRAM_API_ID');
const TELEGRAM_API_HASH = Deno.env.get('TELEGRAM_API_HASH');

// Telegram API endpoints
const TELEGRAM_API_URL = 'https://api.telegram.org';

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, phone, code, botToken, chatId, message } = await req.json();
    
    console.log(`Telegram API action: ${action}`);

    // For now, we'll support Bot API operations
    // Full MTProto client would require a more complex implementation
    
    switch (action) {
      case 'getConfig': {
        // Return the API configuration (without exposing the hash)
        return new Response(JSON.stringify({
          success: true,
          config: {
            apiId: TELEGRAM_API_ID,
            dcOptions: [
              { id: 2, ip: '149.154.167.50', port: 443 }
            ]
          }
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'sendMessage': {
        // Send message via Bot API (requires bot token)
        if (!botToken) {
          return new Response(JSON.stringify({
            success: false,
            error: 'Bot token required for sending messages'
          }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const response = await fetch(
          `${TELEGRAM_API_URL}/bot${botToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text: message,
              parse_mode: 'HTML'
            })
          }
        );

        const data = await response.json();
        console.log('Telegram sendMessage response:', data);

        return new Response(JSON.stringify({
          success: data.ok,
          result: data.result,
          error: data.description
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'getUpdates': {
        // Get updates via Bot API
        if (!botToken) {
          return new Response(JSON.stringify({
            success: false,
            error: 'Bot token required'
          }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const response = await fetch(
          `${TELEGRAM_API_URL}/bot${botToken}/getUpdates`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ timeout: 0 })
          }
        );

        const data = await response.json();
        
        return new Response(JSON.stringify({
          success: data.ok,
          updates: data.result
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'getMe': {
        // Get bot info
        if (!botToken) {
          return new Response(JSON.stringify({
            success: false,
            error: 'Bot token required'
          }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const response = await fetch(
          `${TELEGRAM_API_URL}/bot${botToken}/getMe`
        );

        const data = await response.json();
        
        return new Response(JSON.stringify({
          success: data.ok,
          bot: data.result
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      default:
        return new Response(JSON.stringify({
          success: false,
          error: `Unknown action: ${action}`,
          availableActions: ['getConfig', 'sendMessage', 'getUpdates', 'getMe']
        }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error in telegram-api function:', errorMessage);
    return new Response(JSON.stringify({ 
      success: false,
      error: errorMessage 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
