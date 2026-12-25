// Short celebration cards: after check-in / check-out and for leave sent / approved.
import { registerStrings } from '../index';

registerStrings('moment', {
  en: {
    inTitle: "You're checked in", inLead: 'Have a good shift, {name}.',
    lateTitle: 'Checked in', lateLead: 'Marked late today. It happens.',
    outTitle: 'Shift complete', outLead: 'Have a good evening, {name}.', outLeadDay: 'Well done today, {name}.',
    sentTitle: 'Sent to your manager', sentLead: "You'll get a notification when it's decided.", sentAdminTitle: 'Leave saved',
    approvedTitle: 'Leave approved', approvedLead: 'Enjoy your time off, {name}!',
    checkedOutAt: 'Checked out at {time}',
  },
  pa: {
    inTitle: 'ਤੁਹਾਡੀ ਹਾਜ਼ਰੀ ਲੱਗ ਗਈ', inLead: 'ਸ਼ਿਫ਼ਟ ਵਧੀਆ ਰਹੇ, {name}।',
    lateTitle: 'ਹਾਜ਼ਰੀ ਲੱਗ ਗਈ', lateLead: 'ਅੱਜ ਲੇਟ ਲੱਗੀ। ਕੋਈ ਗੱਲ ਨਹੀਂ।',
    outTitle: 'ਸ਼ਿਫ਼ਟ ਪੂਰੀ', outLead: 'ਸ਼ਾਮ ਵਧੀਆ ਲੰਘੇ, {name}।', outLeadDay: 'ਅੱਜ ਬਹੁਤ ਵਧੀਆ ਕੰਮ, {name}।',
    sentTitle: 'ਮੈਨੇਜਰ ਨੂੰ ਭੇਜੀ ਗਈ', sentLead: 'ਫ਼ੈਸਲਾ ਹੋਣ ਤੇ ਤੁਹਾਨੂੰ ਸੂਚਨਾ ਮਿਲੇਗੀ।', sentAdminTitle: 'ਛੁੱਟੀ ਸੰਭਾਲੀ ਗਈ',
    approvedTitle: 'ਛੁੱਟੀ ਮਨਜ਼ੂਰ', approvedLead: 'ਛੁੱਟੀ ਦਾ ਆਨੰਦ ਲਓ, {name}!',
    checkedOutAt: '{time} ਵਜੇ ਚੈੱਕ ਆਊਟ',
  },
  hi: {
    inTitle: 'आपकी हाज़िरी लग गई', inLead: 'शिफ़्ट अच्छी रहे, {name}।',
    lateTitle: 'हाज़िरी लग गई', lateLead: 'आज लेट लगी। कोई बात नहीं।',
    outTitle: 'शिफ़्ट पूरी', outLead: 'शाम अच्छी बीते, {name}।', outLeadDay: 'आज बहुत बढ़िया काम, {name}।',
    sentTitle: 'मैनेजर को भेजी गई', sentLead: 'फ़ैसला होने पर आपको सूचना मिलेगी।', sentAdminTitle: 'छुट्टी सहेजी गई',
    approvedTitle: 'छुट्टी मंज़ूर', approvedLead: 'छुट्टी का आनंद लीजिए, {name}!',
    checkedOutAt: '{time} बजे चेक आउट',
  },
});
