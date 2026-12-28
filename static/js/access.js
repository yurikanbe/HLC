// access.html用のJavaScript

(function() {
  'use strict';

  const grid = document.getElementById("grid");
  const emptyMsg = document.getElementById("emptyMsg");

  if (!grid || !emptyMsg) {
    console.error('必要な要素が見つかりません');
    return;
  }

  // 認証トークンの取得
  function getAuthToken() {
    return localStorage.getItem("japanft_token");
  }

  // APIから購入履歴を取得
  async function fetchPurchases() {
    const token = getAuthToken();
    if (!token) {
      return null;
    }

    try {
      const response = await fetch("/api/purchases", {
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem("japanft_token");
          localStorage.removeItem("japanft_user");
          return null;
        }
        return [];
      }

      return await response.json();
    } catch (error) {
      console.error('購入履歴の取得エラー:', error);
      return [];
    }
  }

  // 購入履歴からNFT情報を取得
  async function getNFTDetails(nftId) {
    try {
      const response = await fetch(`/api/nfts/${nftId}`);
      if (!response.ok) {
        return null;
      }
      return await response.json();
    } catch (error) {
      console.error(`NFT ${nftId} の取得エラー:`, error);
      return null;
    }
  }

  // サーバーで発行済みのトークンを nft_id -> token の形で取得
  async function fetchAccessMap() {
    const token = getAuthToken();
    const map = {};
    if (!token) {
      return map;
    }

    try {
      const response = await fetch("/api/access-tokens", {
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        }
      });
      if (!response.ok) {
        return map;
      }
      const tokens = await response.json();
      // 一覧は新しい順なので、最初に見つかったものを最新として使う
      tokens.forEach(item => {
        if (!(item.nft_id in map)) {
          map[item.nft_id] = item.token;
        }
      });
      return map;
    } catch (error) {
      console.error('アクセストークン一覧の取得エラー:', error);
      return map;
    }
  }

  // サーバーに閲覧URL用トークンを発行してもらう
  async function issueToken(nftId) {
    const token = getAuthToken();
    if (!token) {
      return null;
    }

    try {
      const response = await fetch("/api/access-tokens", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ nft_id: nftId })
      });
      if (!response.ok) {
        return null;
      }
      const data = await response.json();
      return data.token || null;
    } catch (error) {
      console.error('アクセストークンの発行エラー:', error);
      return null;
    }
  }

  function buildUrl(nftId, token) {
    return `/view?pid=${encodeURIComponent(nftId)}&t=${encodeURIComponent(token)}`;
  }

  async function ensureUrl(nftId, accessMap) {
    if (accessMap[nftId]) {
      return buildUrl(nftId, accessMap[nftId]);
    }
    const token = await issueToken(nftId);
    if (!token) {
      return null;
    }
    accessMap[nftId] = token;
    return buildUrl(nftId, token);
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        alert("URLをコピーしました");
      }).catch(error => {
        console.error('クリップボードへのコピーに失敗しました:', error);
        fallbackCopyToClipboard(text);
      });
    } else {
      fallbackCopyToClipboard(text);
    }
  }

  function fallbackCopyToClipboard(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      alert("URLをコピーしました");
    } catch (error) {
      console.error('フォールバックコピーに失敗しました:', error);
      alert("URLのコピーに失敗しました");
    }
  }

  async function render() {
    try {
      grid.innerHTML = "";

      const items = await fetchPurchases();
      if (!items) {
        emptyMsg.hidden = false;
        emptyMsg.textContent = "ログインが必要です";
        return;
      }

      if (items.length === 0) {
        emptyMsg.hidden = false;
        emptyMsg.textContent = "購入済みの商品がありません。";
        return;
      }

      emptyMsg.hidden = true;
      const accessMap = await fetchAccessMap();

      for (const purchase of items) {
        const nft = await getNFTDetails(purchase.nft_id);
        if (!nft) {
          continue;
        }
        const url = await ensureUrl(purchase.nft_id, accessMap);

        const card = document.createElement("article");
        card.className = "card";
        card.innerHTML = `
          <div class="thumb"><img src="${nft.image || nft.image_url || ''}" alt="${nft.name}"></div>
          <div class="content">
            <div class="card-title">${nft.name}</div>
            <div class="urlbox">
              <input class="input" id="url_${purchase.nft_id}" readonly value="${url || ''}" placeholder="発行できませんでした">
              <div class="row">
                <button class="btn" type="button" data-action="copy">コピー</button>
                <button class="btn" type="button" data-action="reissue">URL再発行</button>
                <a class="btn primary" href="${url || '#'}" target="_blank">閲覧ページを開く</a>
              </div>
            </div>
          </div>
        `;

        const copyBtn = card.querySelector('[data-action="copy"]');
        const reBtn = card.querySelector('[data-action="reissue"]');
        const input = card.querySelector('#url_' + purchase.nft_id);
        const openLink = card.querySelector('a.primary');

        copyBtn.addEventListener('click', () => copyToClipboard(input.value));
        reBtn.addEventListener('click', async () => {
          const token = await issueToken(purchase.nft_id);
          if (token) {
            accessMap[purchase.nft_id] = token;
            input.value = buildUrl(purchase.nft_id, token);
            if (openLink) {
              openLink.href = input.value;
            }
          }
        });

        grid.appendChild(card);
      }
    } catch (error) {
      console.error('レンダリングでエラーが発生しました:', error);
    }
  }

  render();
})();
