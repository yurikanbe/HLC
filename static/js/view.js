// view.html用のJavaScript

(function() {
  'use strict';

  function parseQuery() {
    const p = new URLSearchParams(location.search);
    return { pid: p.get('pid'), t: p.get('t') || p.get('token') };
  }

  const notice = document.getElementById('notice');
  const viewer = document.getElementById('viewer');
  const title = document.getElementById('title');
  const image = document.getElementById('image');
  const meta = document.getElementById('meta');

  if (!notice || !viewer || !title || !image || !meta) {
    console.error('必要な要素が見つかりません');
    return;
  }

  // サーバーで閲覧トークンを確認して作品情報を取得（ログイン不要）
  async function fetchView(token) {
    try {
      const response = await fetch(`/api/view/${encodeURIComponent(token)}`);
      if (!response.ok) {
        return null;
      }
      return await response.json();
    } catch (error) {
      console.error('閲覧情報の取得エラー:', error);
      return null;
    }
  }

  // DOMContentLoadedを待ってから実行
  function runInit() {
    (async function init() {
      try {
        const { pid, t } = parseQuery();

        if (!t) {
          notice.hidden = false;
          notice.textContent = '無効なURLです（トークンがありません）';
          return;
        }

        const nft = await fetchView(t);
        if (!nft) {
          notice.hidden = false;
          notice.textContent = 'アクセス権がありません（トークンが無効です）';
          return;
        }

        // pid が付いている場合は、トークンの作品と一致するか確認する
        if (pid) {
          const nftId = nft.nft_id !== undefined ? nft.nft_id : nft.id;
          if (String(nftId) !== String(parseInt(pid, 10))) {
            notice.hidden = false;
            notice.textContent = 'アクセス権がありません（トークンが無効です）';
            return;
          }
        }

        // OK: show content
        title.textContent = nft.name;
        image.src = nft.image || nft.image_url || '';
        image.alt = nft.name;
        const parts = [];
        if (nft.creator) {
          parts.push(`作成者: ${nft.creator}`);
        }
        if (nft.owner) {
          parts.push(`所有者: ${nft.owner}`);
        }
        if (nft.created_at) {
          parts.push(`作成日: ${new Date(nft.created_at).toLocaleString('ja-JP')}`);
        }
        meta.textContent = parts.join(' / ');
        notice.hidden = true;
        viewer.hidden = false;
      } catch (error) {
        console.error('初期化でエラーが発生しました:', error);
        if (notice) {
          notice.hidden = false;
          notice.textContent = 'エラーが発生しました。ページを再読み込みしてください。';
        }
      }
    })();
  }

  // DOMContentLoadedを待つ
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runInit);
  } else {
    runInit();
  }
})();
