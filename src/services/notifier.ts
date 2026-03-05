import TelegramBot from 'node-telegram-bot-api';

export class Notifier {
    private bot: TelegramBot | null = null;
    private chatId: string;

    constructor() {
        const token = process.env.TELEGRAM_BOT_TOKEN;
        this.chatId = process.env.TELEGRAM_CHAT_ID || '';

        if (token && token !== 'your_bot_token_here' && this.chatId && this.chatId !== 'your_chat_id_here') {
            try {
                this.bot = new TelegramBot(token, { polling: false });
                console.log('[Notifier] Telegram bot initialized');
            } catch (err) {
                console.error('[Notifier] Failed to initialize Telegram bot:', err);
            }
        } else {
            console.warn('[Notifier] Missing Telegram credentials. Notifications are DISABLED.');
        }
    }

    async sendAlert(markdownMessage: string): Promise<void> {
        if (!this.bot || !this.chatId) {
            console.log('--- NEW ALERT (Notifications Disabled) ---');
            console.log(markdownMessage);
            return;
        }

        try {
            await this.bot.sendMessage(this.chatId, markdownMessage, {
                parse_mode: 'Markdown',
                disable_web_page_preview: true,
            });
            console.log('[Notifier] Alert sent to Telegram');
        } catch (error) {
            console.error('[Notifier] Failed to send Telegram message:', error);
        }
    }
}
