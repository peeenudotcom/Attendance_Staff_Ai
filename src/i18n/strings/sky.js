// Living sky on Home, its moments (check in / out, leave sent / approved) and the Animations setting.
import { registerStrings } from '../index';

registerStrings('sky', {
  en: {
    greet: '{greeting}, {name}.', greetDone: 'Well done today, {name}.',
    inTitle: "You're checked in", inLead: 'Have a good shift, {name}.',
    lateTitle: 'Checked in', lateLead: 'Marked late today. It happens.',
    outTitle: 'Shift complete', outLead: 'Have a good evening, {name}.', outLeadNight: 'Good morning. Rest well, {name}.',
    sentTitle: 'Sent to your manager', sentLead: "You'll get a notification when it's decided.", sentAdminTitle: 'Leave saved',
    approvedTitle: 'Leave approved', approvedLead: 'Enjoy your time off, {name}!',
    endsAt: 'Shift ends {time}', recorded: '{from} – {to} · recorded',
    lanterns: 'A lantern lights up on the lake as each person checks in.',
    motion: 'Animations', motionFull: 'Full', motionSimple: 'Simple', motionOff: 'Off',
    motionNote: 'Full: the living sky moves and celebrates your day. Simple: a still sky and quick confirmations. Off: plain screens.',
    motionCompanyOff: 'Your company has turned the living sky off.',
  },
  pa: {
    greet: '{greeting}, {name}।', greetDone: 'ਅੱਜ ਬਹੁਤ ਵਧੀਆ ਕੰਮ, {name}।',
    inTitle: 'ਤੁਹਾਡੀ ਹਾਜ਼ਰੀ ਲੱਗ ਗਈ', inLead: 'ਸ਼ਿਫ਼ਟ ਵਧੀਆ ਰਹੇ, {name}।',
    lateTitle: 'ਹਾਜ਼ਰੀ ਲੱਗ ਗਈ', lateLead: 'ਅੱਜ ਲੇਟ ਲੱਗੀ। ਕੋਈ ਗੱਲ ਨਹੀਂ।',
    outTitle: 'ਸ਼ਿਫ਼ਟ ਪੂਰੀ', outLead: 'ਸ਼ਾਮ ਵਧੀਆ ਲੰਘੇ, {name}।', outLeadNight: 'ਸ਼ੁਭ ਸਵੇਰ। ਆਰਾਮ ਕਰੋ, {name}।',
    sentTitle: 'ਮੈਨੇਜਰ ਨੂੰ ਭੇਜੀ ਗਈ', sentLead: 'ਫ਼ੈਸਲਾ ਹੋਣ ਤੇ ਤੁਹਾਨੂੰ ਸੂਚਨਾ ਮਿਲੇਗੀ।', sentAdminTitle: 'ਛੁੱਟੀ ਸੰਭਾਲੀ ਗਈ',
    approvedTitle: 'ਛੁੱਟੀ ਮਨਜ਼ੂਰ', approvedLead: 'ਛੁੱਟੀ ਦਾ ਆਨੰਦ ਲਓ, {name}!',
    endsAt: 'ਸ਼ਿਫ਼ਟ {time} ਤੇ ਖ਼ਤਮ', recorded: '{from} – {to} · ਦਰਜ',
    lanterns: 'ਹਰ ਹਾਜ਼ਰ ਵਿਅਕਤੀ ਲਈ ਝੀਲ ਤੇ ਇੱਕ ਦੀਵਾ ਜਗਦਾ ਹੈ।',
    motion: 'ਐਨੀਮੇਸ਼ਨ', motionFull: 'ਪੂਰੀ', motionSimple: 'ਸਾਦੀ', motionOff: 'ਬੰਦ',
    motionNote: 'ਪੂਰੀ: ਅਸਮਾਨ ਚੱਲਦਾ ਹੈ ਅਤੇ ਤੁਹਾਡੇ ਦਿਨ ਦੀ ਖ਼ੁਸ਼ੀ ਮਨਾਉਂਦਾ ਹੈ। ਸਾਦੀ: ਸਥਿਰ ਅਸਮਾਨ ਅਤੇ ਛੋਟੀ ਪੁਸ਼ਟੀ। ਬੰਦ: ਸਾਦੀਆਂ ਸਕ੍ਰੀਨਾਂ।',
    motionCompanyOff: 'ਤੁਹਾਡੀ ਕੰਪਨੀ ਨੇ ਜੀਵੰਤ ਅਸਮਾਨ ਬੰਦ ਕੀਤਾ ਹੋਇਆ ਹੈ।',
  },
  hi: {
    greet: '{greeting}, {name}।', greetDone: 'आज बहुत बढ़िया काम, {name}।',
    inTitle: 'आपकी हाज़िरी लग गई', inLead: 'शिफ़्ट अच्छी रहे, {name}।',
    lateTitle: 'हाज़िरी लग गई', lateLead: 'आज लेट लगी। कोई बात नहीं।',
    outTitle: 'शिफ़्ट पूरी', outLead: 'शाम अच्छी बीते, {name}।', outLeadNight: 'सुप्रभात। आराम कीजिए, {name}।',
    sentTitle: 'मैनेजर को भेजी गई', sentLead: 'फ़ैसला होने पर आपको सूचना मिलेगी।', sentAdminTitle: 'छुट्टी सहेजी गई',
    approvedTitle: 'छुट्टी मंज़ूर', approvedLead: 'छुट्टी का आनंद लीजिए, {name}!',
    endsAt: 'शिफ़्ट {time} पर ख़त्म', recorded: '{from} – {to} · दर्ज',
    lanterns: 'हर हाज़िर व्यक्ति के लिए झील पर एक दीया जलता है।',
    motion: 'एनिमेशन', motionFull: 'पूरा', motionSimple: 'सादा', motionOff: 'बंद',
    motionNote: 'पूरा: आसमान चलता है और आपके दिन की ख़ुशी मनाता है। सादा: स्थिर आसमान और छोटी पुष्टि। बंद: सादी स्क्रीनें।',
    motionCompanyOff: 'आपकी कंपनी ने जीवंत आसमान बंद किया हुआ है।',
  },
});
