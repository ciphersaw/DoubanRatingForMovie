// ==UserScript==
// @name         DoubanRatingForMovie
// @name:zh-CN   在线电影添加豆瓣评分
// @namespace    https://github.com/ciphersaw/DoubanRatingForMovie
// @version      1.4.4
// @description  Display Douban rating for online movies such as Tencent Video, iQIYI, Youku, bilibili, Migu Video, Olevod, AIYIFAN and so on.
// @description:zh-CN  在腾讯视频、爱奇艺、优酷、哔哩哔哩、咪咕视频、欧乐影院、爱壹帆等主流电影网站上显示豆瓣评分。
// @author       CipherSaw
// @match        *://*.olehdtv.com/index.php*
// @match        *://*.olevod.com/details*
// @match        *://*.olevod.com/player/vod/*
// @match        *://*.olevod.com/
// @match        *://*.olevod.tv/details*
// @match        *://*.olevod.tv/player/vod/*
// @match        *://*.olevod.tv/
// @match        *://v.qq.com/x/cover/*
// @match        *://www.iqiyi.com/v_*
// @match        *://v.youku.com/v_show/*
// @match        *://www.bilibili.com/bangumi/play/*
// @match        *://www.miguvideo.com/p/detail/*
// @match        *://www.miguvideo.com/mgs/promotion/subject/security-check/prd/index.html*
// @match        *://www.iyf.tv/*
// @match        *://www.yfsp.tv/*
// @require      https://code.jquery.com/jquery-3.6.0.min.js
// @icon         data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==
// @connect      douban.com
// @license      GPL-3.0
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @grant        GM_registerMenuCommand
// @supportURL   https://github.com/ciphersaw/DoubanRatingForMovie/issues
// @downloadURL  https://update.greasyfork.org/scripts/494757/DoubanRatingForMovie.user.js
// @updateURL    https://update.greasyfork.org/scripts/494757/DoubanRatingForMovie.meta.js
// ==/UserScript==

'use strict';

const LOG_LEVELS = {
    NONE: 0,
    ERROR: 1,
    INFO: 2,
    DEBUG: 3
};

class Logger {
    constructor(initialLevel = 'INFO') {
        this.currentLogLevel = LOG_LEVELS[initialLevel] || LOG_LEVELS.INFO;
    }
    error(...args) {
        if (this.currentLogLevel >= LOG_LEVELS.ERROR) {
            console.error(...args);
        }
    }
    info(...args) {
        if (this.currentLogLevel >= LOG_LEVELS.INFO) {
            console.info(...args);
        }
    }
    debug(...args) {
        if (this.currentLogLevel >= LOG_LEVELS.DEBUG) {
            console.debug(...args);
        }
    }
}

const logger = new Logger('INFO');
const TERM_OF_VALID_CACHE = 1;
const PERIOD_OF_CLEARING_CACHE = 1;
const DOUBAN_RATING_API = 'https://www.douban.com/search?cat=1002&q=';
let OLEVOD_titleObserver = null;

(function () {
    initConfigMenu();
    clearExpiredCache();
    const host = location.hostname;
    if (host === 'www.olehdtv.com') {
        OLEHDTV_setRating();
    } else if (host === 'www.olevod.com' || host === 'www.olevod.tv') {
        // Both main site and test site.
        OLEVOD_setRating();
    } else if (host === 'v.qq.com') {
        VQQ_setRating();
    } else if (host === 'www.iqiyi.com') {
        IQIYI_setRating();
    } else if (host === 'v.youku.com') {
        YOUKU_setRating();
    } else if (host === 'www.bilibili.com') {
        BILIBILI_setRating();
    } else if (host === 'www.miguvideo.com') {
        if (location.href.includes('security-check')) {
            MIGU_bypassSecurityCheck();
        } else {
            MIGU_setRating();
        }
    } else if (host === 'www.iyf.tv' || host === 'www.yfsp.tv') {
        IYF_setRating();
    }
})();

// ==OLEHDTV==
function OLEHDTV_setRating() {
    const id = OLEHDTV_getID();
    const title = OLEHDTV_getTitle();
    const director = OLEHDTV_getDirector();
    const year = OLEHDTV_getYear();
    getDoubanRating(`olehdtv_${id}`, title, director, year)
        .then(data => {
            OLEHDTV_setMainRating(data.ratingNums, data.url);
        })
        .catch(err => {
            OLEHDTV_setMainRating("N/A", DOUBAN_RATING_API + encodeSpaces(title));
        });
}

function OLEHDTV_getID() {
    const id = /id\/(\d+)/.exec(location.href);
    return id ? id[1] : 0;
}

function OLEHDTV_getTitle() {
    // Remove the annotated suffix of title.
    const suffixRegex = /【.*】$/;
    let clone = $('h2.title').clone();
    clone.children().remove();
    return clone.text().trim().replace(suffixRegex, '');
}

function OLEHDTV_getDirector() {
    let selector = '';
    if (OLEHDTV_isDetailPage()) {
        selector = '.content_min li.data:last';
    } else if (OLEHDTV_isPlayPage()) {
        selector = '.play_content p:first-child';
    }
    const directorText = $(selector).text().trim();
    const directors = /^导演：(.+)$/.exec(directorText);
    if (directors) {
        const array = directors[1].split(/\s+/);
        return array[0];
    } else {
        return '';
    }
}

function OLEHDTV_getYear() {
    let selector = '';
    if (OLEHDTV_isDetailPage()) {
        selector = 'ul li.data:first-child';
    } else if (OLEHDTV_isPlayPage()) {
        selector = '.play_text a';
    }
    const yearText = $(selector).text().trim();
    const year = /\d{4}/.exec(yearText);
    return year ? year[0] : '';
}

function OLEHDTV_setMainRating(ratingNums, url) {
    const doubanLink = `<a href="${url}" target="_blank">豆瓣评分：${ratingNums}</a>`;
    if (OLEHDTV_isDetailPage()) {
        let ratingObj = $('.content_detail .data>.text_muted:first-child');
        ratingObj.empty();
        ratingObj.append(doubanLink);
    } else if (OLEHDTV_isPlayPage()) {
        let ratingObj = $('.play_text .nstem');
        const replacedHTML = ratingObj.html().replace('豆瓣评分：', '');
        ratingObj.html(replacedHTML);
        ratingObj.append(doubanLink);
    }
}

function OLEHDTV_isDetailPage() {
    return /.+\/vod\/detail\/id\/\d+.*/.test(location.href);
}

function OLEHDTV_isPlayPage() {
    return /.+\/vod\/play\/id\/\d+.*/.test(location.href);
}

// ==OLEVOD==
function OLEVOD_setRating() {
    // Avoid duplicate initialization when the script is injected again after SPA navigation.
    if (window.__doubanRatingForMovieOLEVODStarted) {
        return;
    }
    window.__doubanRatingForMovieOLEVODStarted = true;

    OLEVOD_setRating_SPA();
    // Set MutationObserver for changing page.
    let lastUrl = location.href;
    const urlObserver = new MutationObserver(observerCallback);
    urlObserver.observe(document, {subtree: true, childList: true});

    // Also watch SPA navigation triggered by the History API.
    ['pushState', 'replaceState'].forEach(function (method) {
        const original = history[method];
        history[method] = function (...args) {
            original.apply(this, args);
            observerCallback();
        };
    });
    window.addEventListener('popstate', observerCallback);

    function observerCallback() {
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            OLEVOD_setRating_SPA();
        }
    }
}

async function OLEVOD_setRating_SPA() {
    // Remove the Douban rating of the previous page.
    OLEVOD_removeMainRating();
    // Check if the current URL is a movie detail or play page.
    if (!OLEVOD_isDetailPage() && !OLEVOD_isPlayPage()) {
        return;
    }

    const id = OLEVOD_getID();
    let title = '';
    try {
        title = await OLEVOD_waitForTitle(1000, 10);
    } catch (error) {
        logger.error(`OLEVOD_waitForTitle: id=${id} error=${error}`);
        return;
    }
    // Note that director and year must be selected after OLEVOD_waitForTitle,
    // which means elements have been already loaded and do not need to wait again.
    const director = OLEVOD_getDirector();
    const year = OLEVOD_getYear();
    getDoubanRating(`olevod_${id}`, title, director, year)
        .then(data => {
            OLEVOD_setMainRating(data.ratingNums, data.url);
        })
        .catch(err => {
            OLEVOD_setMainRating("N/A", DOUBAN_RATING_API + encodeSpaces(title));
        });
}

function OLEVOD_removeMainRating() {
    if (OLEVOD_titleObserver) {
        OLEVOD_titleObserver.disconnect();
        OLEVOD_titleObserver = null;
    }
    $('.pc-container .info .label.douban-rating').remove();
    let ratingObj = $('#pane-first .tab-label .wes[data-douban-original-html]');
    const originalHTML = ratingObj.attr('data-douban-original-html');
    if (originalHTML !== undefined) {
        ratingObj.html(originalHTML);
        ratingObj.removeAttr('data-douban-original-html');
    }
}

function OLEVOD_getID() {
    const id = /\d{1,2}-\d{4,5}/.exec(location.href);
    return id ? id[0] : 0;
}

function OLEVOD_waitForTitle(delay, iterations) {
    let selector = '';
    if (OLEVOD_isDetailPage()) {
        selector = ".pc-container .info .title";
    } else if (OLEVOD_isPlayPage()) {
        selector = ".el-tabs__content .tab-label";
    }
    return waitForElement(selector, delay, iterations, obj => OLEVOD_resolveTitle(obj));
}

function OLEVOD_resolveTitle(obj) {
    // Remove the annotated suffix of title.
    const suffixRegex = /【.*】$/;
    if (OLEVOD_isDetailPage()) {
        return obj.text().trim().replace(suffixRegex, '');
    } else if (OLEVOD_isPlayPage()) {
        const clone = obj.clone();
        clone.children().remove();
        return clone.text().trim().replace(suffixRegex, '');
    }
}

function OLEVOD_getDirector() {
    if (OLEVOD_isDetailPage()) {
        const directorText = $('.pc-container .info p:nth-of-type(2)').text().trim();
        const directors = /^导演：(.+)$/.exec(directorText);
        if (directors) {
            const array = directors[1].split(/\s*\/\s*/);
            return array[0];
        } else {
            return '';
        }
    } else if (OLEVOD_isPlayPage()) {
        // Director is not found in the movie play page.
        return '';
    }
}

function OLEVOD_getYear() {
    let selector = '';
    if (OLEVOD_isDetailPage()) {
        selector = '.pc-container .info .label';
    } else if (OLEVOD_isPlayPage()) {
        selector = '.el-tabs__content .tab-label p.wes';
    }
    const yearText = $(selector).text().trim();
    const year = /\d{4}/.exec(yearText);
    return year ? year[0] : '';
}

function OLEVOD_setMainRating(ratingNums, url) {
    // Remove the Douban rating of the previous page.
    OLEVOD_removeMainRating();
    if (OLEVOD_isDetailPage()) {
        let ratingObj = $('.pc-container .info .label:first-child');
        ratingObj.before(`<span class="label douban-rating"><a href="${url}" target="_blank" style="color:white">豆瓣评分：${ratingNums}</a></span>`);

        // Set MutationObserver for the title element of current page.
        const titleObj = $('.pc-container .info .title');
        if (titleObj.length > 0) {
            const originalText = OLEVOD_resolveTitle(titleObj);
            OLEVOD_titleObserver = new MutationObserver(observerCallback);
            OLEVOD_titleObserver.observe(titleObj[0], {subtree: true, childList: true, characterData: true});

            function observerCallback() {
                // If the movie page is reloaded by AJAX,
                // remove the Douban rating of current page and reset for the new page.
                if (originalText !== OLEVOD_resolveTitle(titleObj)) {
                    OLEVOD_removeMainRating();
                    OLEVOD_setRating_SPA();
                }
            }
        }
    } else if (OLEVOD_isPlayPage()) {
        let ratingObj = $('#pane-first .tab-label .wes');
        const clone = ratingObj.clone();
        clone.children().remove();
        const originalText = clone.text().trim();
        const array = originalText.split(/ +/);
        if (array.length === 2) {
            ratingObj.attr('data-douban-original-html', ratingObj.html());
            const revisedHTML = `${array[0]} <a href="${url}" target="_blank" style="color:#798499">豆瓣${ratingNums}</a>/${array[1]}`;
            ratingObj.html(revisedHTML);
        }
    }
}

function OLEVOD_isDetailPage() {
    return /.+\/details-\d{1,2}-\d{4,5}\.html/.test(location.href);
}

function OLEVOD_isPlayPage() {
    return /.+\/player\/vod\/\d{1,2}-\d{4,5}-\d+\.html/.test(location.href);
}

// ==VQQ==
async function VQQ_setRating() {
    const id = VQQ_getID();
    let title = '';
    try {
        title = await VQQ_waitForTitle(1000, 10);
    } catch (error) {
        logger.error(`VQQ_waitForTitle: id=${id} error=${error}`);
        return;
    }
    // Note that director and year must be selected after VQQ_waitForTitle,
    // which means elements have been already loaded and do not need to wait again.
    const director = VQQ_getDirector();
    const year = VQQ_getYear();
    getDoubanRating(`vqq_${id}`, title, director, year)
        .then(data => {
            VQQ_setMainRating(data.ratingNums, data.url);
        })
        .catch(err => {
            VQQ_setMainRating("N/A", DOUBAN_RATING_API + encodeSpaces(title));
        });
}

function VQQ_getID() {
    const id = /x\/cover\/([^\/.]+)/.exec(location.href);
    return id ? id[1] : 0;
}

function VQQ_waitForTitle(delay, iterations) {
    const selector = 'div.intro-title';
    return waitForElement(selector, delay, iterations, obj => {
        const suffixRegex = /\[.*\]$/;
        const title = obj.attr('title');
        return title.trim().replace(suffixRegex, '');
    });
}

function VQQ_getDirector() {
    const directorElements = $('div.desc-info .star-item');
    return directorElements.first().text().trim() || '';

}

function VQQ_getYear() {
    const yearElement = $('div.desc-info .info-item:nth-child(2)');
    const yearText = yearElement.text().trim();
    const year = /^\d{4}$/.exec(yearText);
    return year ? year[0] : '';
}

async function VQQ_setMainRating(ratingNums, url) {
    // Wait for the rating tags container to be loaded.
    try {
        await VQQ_waitForRatingTags(1000, 10);
    } catch (error) {
        logger.error(`VQQ_waitForRatingTags: error=${error}`);
        return;
    }
    // Find and set the Douban rating element.
    const doubanRatingElement = $('div.intro-tag[dt-params*="title=douban"] span.intro-tag__text');
    if (doubanRatingElement.length > 0) {
        // If Douban rating element exists, update its link.
        const originalText = doubanRatingElement.text();
        doubanRatingElement.html(`<a href="${url}" target="_blank">${originalText}</a>`);
    } else {
        // If not, find Tencent rating's parent container.
        const tencentRatingContainer = $('div.intro-tag[dt-params*="title=tencent"]').closest('div.intro-tags');
        if (tencentRatingContainer.length > 0) {
            // Create Douban rating container and place it after Tencent rating.
            let displayText = ratingNums;
            if (ratingNums !== '暂无评分' && ratingNums !== 'N/A') {
                displayText = `${ratingNums}分`;
            }
            tencentRatingContainer.after(`
                <div class="intro-tags" data-v-62f1ab82>
                    <div class="intro-tag" data-v-62f1ab82 data-v-abe944e3 dt-eid="grade" dt-params="cid=${VQQ_getID()}&mod_id=mod_introduce&pgid=page_detail&title=douban">
                        <span class="intro-tag__text" data-v-abe944e3>
                            <a href="${url}" target="_blank">豆瓣 ${displayText}</a>
                        </span>
                    </div>
                </div>
            `);
        }
    }
}

function VQQ_waitForRatingTags(delay, iterations) {
    // Wait for any rating tag (tencent/douban/imdb) to be loaded.
    const selector = 'div.intro-tag[dt-params*="title="]';
    return waitForElement(selector, delay, iterations, obj => 'ready');
}

// ==IQIYI==
async function IQIYI_setRating() {
    const id = IQIYI_getID();
    let title = '';
    try {
        title = await IQIYI_waitForTitle(1000, 10);
    } catch (error) {
        logger.error(`IQIYI_waitForTitle: id=${id} error=${error}`);
        return;
    }
    // It is hard to get director and year in IQIYI, so set them to null temporarily.
    const director = '';
    const year = '';
    getDoubanRating(`iqiyi_${id}`, title, director, year)
        .then(data => {
            IQIYI_setMainRating(data.ratingNums, data.url);
        })
        .catch(err => {
            IQIYI_setMainRating("N/A", DOUBAN_RATING_API + encodeSpaces(title));
        });
}

function IQIYI_getID() {
    const id = /v_(\S+).html/.exec(location.href);
    return id ? id[1] : 0;
}

function IQIYI_waitForTitle(delay, iterations) {
    const selector = '.meta_titleNotCloud__hcX4j';
    return waitForElement(selector, delay, iterations, obj => {
        const suffixRegex = /（.*）$/;
        return obj.text().trim().replace(suffixRegex, '');
    });
}

function IQIYI_setMainRating(ratingNums, url) {
    let count = 0;
    const intervalID = setInterval(() => {
        const obj = $('#doubanRating');
        if (obj.length === 0) {
            count = 0;
            // Set the title text block to flex row layout, so title and rating are on the same line.
            let textBlockObj = $('.meta_titleTextBlock__KkAoN');
            textBlockObj.css({"display": "flex", "flex-direction": "row", "align-items": "center", "flex-wrap": "wrap"});
            // Insert rating div element after title div element.
            let ratingObj = $('.meta_titleNotCloud__hcX4j');
            ratingObj.after(`<div id="doubanRating" style="margin-right:6px"><a href="${url}" target="_blank" style="color:#ff8000; font-family:IQYHT-Medium">豆瓣${ratingNums}</a></div>`);
        } else {
            count++;
        }
        // If rating div element is not overwritten and removed in 10s, then clear interval.
        if (count === 10) {
            clearInterval(intervalID);
        }
    }, 1000);
}

// ==YOUKU==
function YOUKU_setRating() {
    const id = YOUKU_getID();
    const title = YOUKU_getTitle();
    // It is hard to get director and year in YOUKU, so set them to null temporarily.
    const director = '';
    const year = '';
    getDoubanRating(`youku_${id}`, title, director, year)
        .then(data => {
            YOUKU_setMainRating(data.ratingNums, data.url);
        })
        .catch(err => {
            YOUKU_setMainRating("N/A", DOUBAN_RATING_API + encodeSpaces(title));
        });
}

function YOUKU_getID() {
    const id = /id_(\S+).html/.exec(location.href);
    return id ? id[1] : 0;
}

function YOUKU_getTitle() {
    const title = $('.title');
    return title.text().trim();
}

function YOUKU_setMainRating(ratingNums, url) {
    let ratingObj = $('div.title');
    ratingObj.after(`<a href="${url}" target="_blank" style="vertical-align:middle; margin-left:12px; color:rgba(255,255,255,0.400)">豆瓣${ratingNums}</a>`);
}

// ==BILIBILI==
function BILIBILI_setRating() {
    BILIBILI_setRating_SPA();
    // Set MutationObserver for the title element of current page.
    const titleObj = $('.mediainfo_mediaTitle__Zyiqh');
    if (titleObj.length > 0) {
        let originalText = titleObj.text().trim();
        const observer = new MutationObserver(observerCallback);
        observer.observe(titleObj[0], { childList: true, subtree: true, characterData: true });

        function observerCallback(mutations, observer) {
            mutations.forEach(function (mutation) {
                // Check if the character data is changed.
                if (mutation.type === 'characterData') {
                    const changedText = mutation.target.data.trim();
                    // If the movie page is reloaded by AJAX,
                    // remove the Douban rating of current page and reset for the new page.
                    if (originalText !== changedText) {
                        originalText = changedText;
                       let ratingObj = $('.mediainfo_mediaRating__C5uvV');
                        if (ratingObj.length > 1) {
                            ratingObj.last().remove();
                        } else {
                            ratingObj = $('.mediainfo_mediaRight__SDOq4 .mediainfo_mediaDesc__jjRiB:eq(0)');
                            ratingObj.find('a').remove();
                        }
                        BILIBILI_setRating_SPA();
                    }
                }
            });
        }
    }
}

function BILIBILI_setRating_SPA() {
    const id = BILIBILI_getID();
    const title = BILIBILI_getTitle();
    // It is hard to get director in BILIBILI, so set them to null temporarily.
    const director = '';
    const year = BILIBILI_getYear();
    getDoubanRating(`bilibili_${id}`, title, director, year)
        .then(data => {
            BILIBILI_setMainRating(data.ratingNums, data.url);
        })
        .catch(err => {
            BILIBILI_setMainRating("N/A", DOUBAN_RATING_API + encodeSpaces(title));
        });
}

function BILIBILI_getID() {
    const id = /bangumi\/play\/(\w+)/.exec(location.href);
    return id ? id[1] : 0;
}

function BILIBILI_getTitle() {
    const title = $('.mediainfo_mediaTitle__Zyiqh');
    return title.text().trim();
}

function BILIBILI_getYear() {
    const yearText = $('.mediainfo_mediaRight__SDOq4 .mediainfo_mediaDesc__jjRiB:eq(1)').text().trim();
    const year = /(^|\S*· )(\d{4})(年| ·\S*)/.exec(yearText);
    return year ? year[2] : '';
}

function BILIBILI_setMainRating(ratingNums, url) {
    let ratingObj = $('.mediainfo_mediaRating__C5uvV');
    if (ratingObj.length > 0) {
        const mediaRatingDiv = $(`<div class="mediainfo_mediaRating__C5uvV"></div>`);
        const mediaScoreDiv = $(`<div class="mediainfo_score__SQ_KG"></div>`);
        const ratingLink = $(`<a href="${url}" target="_blank">${ratingNums}</a>`);
        const ratiTextDiv = $(`<div class="mediainfo_ratingText__N8GtM">豆瓣评分</div>`);
        mediaScoreDiv.append(ratingLink);
        // Add span element only for the rating number.
        if (ratingNums !== '暂无评分' && ratingNums !== 'N/A') {
            mediaScoreDiv.append(`<span class="mediainfo_suffix__fXV4_">分</span>`);
        }
        // Combine all elements.
        mediaRatingDiv.append(mediaScoreDiv).append(ratiTextDiv);
        ratingObj.after(mediaRatingDiv);
    } else {
        ratingObj = $('.mediainfo_mediaRight__SDOq4 .mediainfo_mediaDesc__jjRiB:eq(0)');
        ratingObj.prepend(`<a href="${url}" target="_blank">豆瓣${ratingNums}&nbsp;&nbsp;·&nbsp;&nbsp;<!-- --></a>`);
    }
}

// ==MIGU==
async function MIGU_setRating() {
    const id = MIGU_getID();
    let title = '';
    try {
        title = await MIGU_waitForTitle(1000, 10);
    } catch (error) {
        logger.error(`MIGU_waitForTitle: id=${id} error=${error}`);
        return;
    }
    const director = MIGU_getDirector();
    const year = MIGU_getYear();
    getDoubanRating(`migu_${id}`, title, director, year)
        .then(data => {
            MIGU_setMainRating(data.ratingNums, data.url);
        })
        .catch(err => {
            MIGU_setMainRating("N/A", DOUBAN_RATING_API + encodeSpaces(title));
        });
}

function MIGU_getID() {
    const id = /p\/detail\/(\d+)/.exec(location.href);
    return id ? id[1] : 0;
}

function MIGU_waitForTitle(delay, iterations) {
    const selector = '.vod-info-wrap .vod-title-row h2';
    return waitForElement(selector, delay, iterations, obj => obj.text().trim());
}

function MIGU_getDirector() {
    // The new page does not render the director in DOM, but embeds it in window.__CONTENT_INFO__.
    const info = MIGU_getContentInfo();
    return info && info.director ? info.director.trim().split(/\s+/)[0] : '';
}

function MIGU_getYear() {
    const info = MIGU_getContentInfo();
    if (info && info.year) {
        return info.year.trim();
    }
    const yearText = $('.vod-info-wrap .vod-meta-row .vod-meta-text').text().trim();
    const year = /\d{4}/.exec(yearText);
    return year ? year[0] : '';
}

function MIGU_setMainRating(ratingNums, url) {
    const doubanLink = `<a href="${url}" target="_blank" style="margin-left:12px;color:#ff8000">豆瓣${ratingNums}</a>`;
    const scoreObj = $('.vod-info-wrap .vod-meta-row .vod-meta-text .vod-hot');
    if (scoreObj.length > 0) {
        scoreObj.after(doubanLink);
    } else {
        $('.vod-info-wrap .vod-meta-row .vod-meta-text').prepend(doubanLink);
    }
}

function MIGU_getContentInfo() {
    const allInfo = window.__CONTENT_INFO__;
    const contentInfo = allInfo && allInfo[MIGU_getID()];
    if (!contentInfo) {
        return null;
    }
    const pageInfo = contentInfo['1'] || Object.values(contentInfo)[0];
    return pageInfo && pageInfo.body && pageInfo.body.data ? pageInfo.body.data : null;
}

function MIGU_bypassSecurityCheck() {
    // Get the loc parameter from URL which contains the douban URL.
    const urlParams = new URLSearchParams(window.location.search);
    const loc = urlParams.get('loc');
    try {
        // Decode the URL and redirect to it.
        const targetUrl = decodeURIComponent(loc);
        window.location.href = targetUrl;
    } catch (error) {
        logger.error(`MIGU_bypassSecurityCheck: error=${error}`);
    }
}

// ==IYF==
function IYF_setRating() {
    IYF_setRating_SPA();
    // Set MutationObserver for changing page.
    let lastUrl = location.href;
    const observer = new MutationObserver(observerCallback);
    observer.observe(document, {subtree: true, childList: true});

    function observerCallback() {
        if (location.href !== lastUrl) {
            const tmpURL = lastUrl;
            lastUrl = location.href;
            // Do not set rating if the source URL has already been a movie play page,
            // or it may set wrong rating because the previous page is not unloaded completely.
            if (/www\.(iyf|yfsp)\.tv\/play\//.test(tmpURL)) {
                return;
            }
            IYF_setRating_SPA();
        }
    }
}

async function IYF_setRating_SPA() {
    // Check if the current URL is a movie play page.
    if (!/www\.(iyf|yfsp)\.tv\/play\//.test(location.href)) {
        return;
    }

    const id = IYF_getID();
    let title = '';
    try {
        title = await IYF_waitForTitle(1000, 10);
    } catch (error) {
        logger.error(`IYF_waitForTitle: id=${id} error=${error}`);
        return;
    }
    let director = '';
    try {
        director = await IYF_waitForDirector(1000, 10);
    } catch (error) {
        // Note that director is not mandatory, so do not return here.
        logger.error(`IYF_waitForDirector: id=${id} error=${error}`);
    }
    // It is hard to get year in IYF, so set them to null temporarily.
    const year = '';
    getDoubanRating(`iyf_${id}`, title, director, year)
        .then(data => {
            IYF_setMainRating(data.ratingNums, data.url);
        })
        .catch(err => {
            IYF_setMainRating("N/A", DOUBAN_RATING_API + encodeSpaces(title));
        });
}

function IYF_getID() {
    const id = /play\/(\w+)/.exec(location.href);
    return id ? id[1] : 0;
}

function IYF_waitForTitle(delay, iterations) {
    const selector = '.h4.d-inline.h4:first-child';
    return waitForElement(selector, delay, iterations, obj => {
        const suffixRegex = /\(.*\)$/;
        return obj.text().trim().replace(suffixRegex, '');
    });
}

function IYF_waitForDirector(delay, iterations) {
    const selector = 'div.directors span.ng-star-inserted';
    return waitForElement(selector, delay, iterations, obj => {
        return obj.text().trim();
    });
}

function IYF_setMainRating(ratingNums, url) {
    let ratingObj = $('div.d-inline-flex.align-items-center');
    let attr = ratingObj[0].attributes;
    let ngcontentAttr = attr.item(0).name;
    ratingObj.append(`<div ${ngcontentAttr} style="margin: 0 15px; width: 1px; height: 15px; background-color: rgba(255, 255, 255, 0.2);" class="ng-star-inserted"></div>`);
    ratingObj.append(`<div ${ngcontentAttr} class="d-flex align-items-center douban-rating"><div ${ngcontentAttr} class="rate"><div ${ngcontentAttr} class="value"><a ${ngcontentAttr} class="value" href="${url}" target="_blank">豆瓣${ratingNums}</a></div></div></div>`);

    // Set MutationObserver for the title element of current page.
    const titleObj = $('.h4.d-inline.h4:first-child');
    if (titleObj.length > 0) {
       let originalText = titleObj.text().trim();
        const observer = new MutationObserver(observerCallback);
        observer.observe(titleObj[0], { childList: true, subtree: true, characterData: true });

        function observerCallback(mutations, observer) {
            mutations.forEach(function (mutation) {
                // Check if the character data is changed.
                if (mutation.type === 'characterData') {
                    const changedText = mutation.target.data.trim();
                    // If the movie page is reloaded by AJAX,
                    // remove the Douban rating of current page and reset for the new page.
                    if (originalText !== changedText) {
                        let ratingObj = $('div.d-inline-flex.align-items-center');
                        if (ratingObj.children().last().hasClass('douban-rating')) {
                            ratingObj.children().last().remove();
                            ratingObj.children().last().remove();
                        }
                        observer.disconnect();
                        IYF_setRating_SPA();
                    }
                }
            });
        }
    }
}

// ==COMMON==
function initConfigMenu() {
    GM_registerMenuCommand("清空缓存", function() {
        if (confirm("确定要清空所有豆瓣评分缓存数据吗？")) {
            GM_listValues().forEach(key => GM_deleteValue(key));
            logger.info(`Clear all Douban rating cached data`);
        }
    });
}

function clearExpiredCache() {
    const t = GM_getValue('clear_time');
    if (!t || !isValidTime(new Date(t), PERIOD_OF_CLEARING_CACHE)) {
        logger.info(`clearExpiredCache: clear_time=${t}`);
        const idList = GM_listValues();
        idList.forEach(function (id) {
            // Delete the expired IDs periodically.
            const data = GM_getValue(id);
            if (data.uptime && !isValidTime(new Date(data.uptime), TERM_OF_VALID_CACHE)) {
                GM_deleteValue(id);
            }
        });
        GM_setValue('clear_time', new Date().toISOString());
    }
}

function waitForElement(selector, delay = 1000, iterations = 10, resolveFn) {
    return new Promise((resolve, reject) => {
        let count = 0;
        const interval = setInterval(() => {
            const element = $(selector);
            if (element.length > 0) {
                let result = resolveFn(element);
                if (result !== "") {
                    clearInterval(interval);
                    resolve(result);
                }
            } else if (++count >= iterations) {
                clearInterval(interval);
                reject(new Error(`ResolveError: element ${selector} not found after ${iterations} attempts`));
            }
        }, delay);
    });
}

async function getDoubanRating(key, title, director, year) {
    const data = GM_getValue(key);
    if (data && isValidTime(new Date(data.uptime), TERM_OF_VALID_CACHE)) {
        logger.info(`getDoubanRating: title=${title} rating=${data.ratingData.ratingNums} uptime=${data.uptime}`);
        return data.ratingData;
    }

    const url = DOUBAN_RATING_API + encodeSpaces(title);
    logger.info(`getDoubanRating: title=${title} searchURL=${url}`);

    const ratingData = await new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            "method": "GET",
            "url": url,
            "onload": (r) => {
                const response = $($.parseHTML(r.response));
                if (r.status !== 200) {
                    const error = new Error(`StatusError: response status is ${r.status} and message is ${r.statusText}`);
                    reject(error);
                } else {
                    try {
                        let data = resolveDoubanRatingResult(url, director, year, response);
                        logger.info(`getDoubanRating: title=${title} rating=${data.ratingNums}`);
                        resolve(data);
                    } catch (error) {
                        logger.error(`getDoubanRating: title=${title} error=${error}`);
                        reject(error);
                    }
                }
            }
        });
    });

    cacheDoubanRatingData(key, ratingData);
    return ratingData;
}

function isValidTime(uptime, term) {
    const oneDayMillis = 24 * 60 * 60 * 1000;
    const nowDate = new Date();
    const diffMillis = nowDate.getTime() - uptime.getTime();
    return diffMillis < oneDayMillis * term;
}

function cacheDoubanRatingData(key, ratingData) {
    const uptime = new Date().toISOString();
    const data = {
        ratingData,
        uptime
    };
    GM_setValue(key, data);
}

function resolveDoubanRatingResult(searchURL, director, year, data) {
    const s = getDoubanRatingItem(director, year, data);
    if (s === null) {
        throw Error("ResolveError: search result is not found");
    }
    const ratingNums = s.find('.rating_nums').text() || '暂无评分';
    const doubanLink = s.find('.content .title a').attr('href') || '';
    let url = resolveDoubanURL(doubanLink);
    if (url === "") {
        url = searchURL;
    }
    const ratingData = {
        ratingNums,
        url
    }
    return ratingData;
}

function getDoubanRatingItem(director, year, data) {
    let item = null;
    if (director === '' && year === '') {
        item = data.find('.result-list .result:first-child');
    } else {
        const list = data.find('.result-list').children();
        list.each(function () {
            const info = $(this).find('.subject-cast').text();
            const array = info.split(/\s*\/\s*/); // e.g. ['原名:毕业那年', '姚宇', '顾莉雅', '2012']
            if (array.length > 0 && array[0].includes('原名')) {
                array.shift();
            }
            let releaseYear = null;
            if (/^\d{4}$/.test(array[array.length - 1])) {
                releaseYear = array.pop();
            }
            if (director !== '' && array.indexOf(director) === -1) {
                return true;
            }
            if (year !== '' && releaseYear !== year) {
                return true;
            }
            item = $(this);
            return false;
        });
        if (item === null) {
            item = data.find('.result-list .result:first-child');
        }
    }
    return item;
}

function resolveDoubanURL(doubanLink) {
    try {
        return (new URL(doubanLink)).searchParams.get('url');
    } catch (error) {
        logger.error(`resolveDoubanURL: error=${error.message}`);
        return "";
    }
}

function encodeSpaces(text) {
    return text.replace(/ /g, '%20');
}