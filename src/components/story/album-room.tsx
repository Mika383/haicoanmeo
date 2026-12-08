export function AlbumRoom({
  logo,
  coverTitle,
  openHint,
}: {
  logo: string;
  coverTitle: string;
  openHint: string;
}) {
  return (
    <>
      <div className="album-entrance" aria-hidden="true" hidden>
        <div className="album-world">
          <div className="album-view-layer">
            <div className="album-room-space">
              <div className="album-floor"></div>
            </div>
          </div>
          <div className="album-view-layer">
            <div className="album-room-space">
              <div className="album-left-wall"></div>
              <div className="album-left-wall-art">
                <div className="album-wall-print album-wall-print-large">
                  <i></i>
                </div>
                <div className="album-wall-print album-wall-print-small">
                  <i></i>
                </div>
              </div>
            </div>
          </div>
          <div className="album-view-layer">
            <div className="album-room-space">
              <div className="album-back-wall">
                <div className="album-window">
                  <div className="album-window-glass">
                    <div className="album-window-cloud"></div>
                    <div className="album-garden-tree album-garden-tree-far"></div>
                    <div className="album-garden-tree album-garden-tree-near"></div>
                    <div className="album-garden-flowers"></div>
                  </div>
                  <div className="album-window-frame"></div>
                </div>
                <div className="album-curtain album-curtain-left"></div>
                <div className="album-curtain album-curtain-right"></div>
                <div className="album-wall-shelf">
                  <div className="album-shelf-plant mini-plant plant-rose">
                    <div className="plant-stems">
                      <i></i>
                      <i></i>
                      <i></i>
                      <b></b>
                      <b></b>
                      <b></b>
                    </div>
                    <div className="plant-pot"></div>
                  </div>
                  <div className="album-shelf-stack"></div>
                </div>
              </div>
            </div>
          </div>
          <div className="album-view-layer">
            <div className="album-room-space">
              <div className="album-bookcase">
                <div className="album-bookcase-side"></div>
                <div className="album-bookcase-face">
                  <div className="album-bookcase-shelf">
                    <div className="album-room-books">
                      <i></i>
                      <i></i>
                      <i></i>
                      <i></i>
                      <i></i>
                    </div>
                    <div className="album-shelf-vase"></div>
                  </div>
                  <div className="album-bookcase-shelf">
                    <div className="album-shelf-box"></div>
                    <div className="album-room-books album-room-books-short">
                      <i></i>
                      <i></i>
                      <i></i>
                      <i></i>
                    </div>
                  </div>
                  <div className="album-bookcase-doors">
                    <i></i>
                    <i></i>
                  </div>
                </div>
                <div className="album-room-lamp">
                  <i></i>
                </div>
              </div>
              <div className="album-sofa">
                <div className="album-sofa-back"></div>
                <div className="album-sofa-front"></div>
                <div className="album-sofa-seat"></div>
                <div className="album-sofa-arm album-sofa-arm-first"></div>
                <div className="album-sofa-arm album-sofa-arm-last"></div>
                <div className="album-sofa-pillow album-sofa-pillow-rose"></div>
                <div className="album-sofa-pillow album-sofa-pillow-cream"></div>
              </div>
              <div className="album-wastebasket">
                <i></i>
              </div>
              <div className="album-table">
                <div className="album-table-leg album-table-leg-back album-table-leg-left"></div>
                <div className="album-table-leg album-table-leg-back album-table-leg-right"></div>
                <div className="album-table-leg album-table-leg-left"></div>
                <div className="album-table-leg album-table-leg-right"></div>
                <div className="album-table-side"></div>
                <div className="album-table-front"></div>
                <div className="album-table-top">
                  <div className="album-table-surface"></div>
                </div>
              </div>
            </div>
          </div>
          <div className="album-view-layer">
            <div className="album-room-space">
              <div className="album-chair">
                <i className="album-chair-leg"></i>
                <i className="album-chair-leg"></i>
                <i className="album-chair-leg"></i>
                <i className="album-chair-leg"></i>
                <div className="album-chair-seat"></div>
                <div className="album-chair-apron"></div>
                <div className="album-chair-back"></div>
              </div>
            </div>
          </div>
          <div className="album-view-layer">
            <div className="album-room-space">
              <div className="album-table">
                <div className="album-table-top album-table-contents">
                  <div className="album-desk-notebook"></div>
                  <div className="album-desk-pencil"></div>
                  <div className="album-desk-mug">
                    <i></i>
                  </div>
                  <div className="album-rest">
                    <div className="album-desk-shadow"></div>
                    <div className="album-hold">
                      <div className="album-leaves">
                        <div className="album-endpaper"></div>
                      </div>
                      <div className="album-cover">
                        <div className="album-cover-front">
                          <img src={logo} alt="" width="220" height="140" />
                          <p>Kỷ niệm của tụi mình</p>
                        </div>
                        <div className="album-cover-lining"></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <p className="album-entrance-hint">
          {openHint} <span>↓</span>
        </p>
      </div>
      <div className="album-reading-surface" aria-hidden="true" hidden></div>
    </>
  );
}
